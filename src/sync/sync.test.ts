import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY, createDebouncedStorage, createVersionedStorage } from "../persistence";
import type { KeyValueStorage } from "../persistence";
import { createAppStore } from "../store";
import v2Snapshot from "../test-fixtures/v2-snapshot.json";
import type { Session } from "../types";
import { PULL_OVERLAP_MS, SyncError, createSyncEngine, retryDelayMs } from "./engine";
import type { SyncClient } from "./engine";
import { applyRemote, recordsFromRows, recordsOf } from "./merge";
import { COLLECTIONS, TABLE, fromRow, isUploadable, toRow } from "./rows";
import type { Collection, SyncRow, SyncTable } from "./rows";

// Source: the sync spec from the plan this work builds on (LOGT-42 report):
// the newer updatedAt wins per record, delete marks travel, open workouts
// upload once finished, built-in exercises and device-only settings never
// upload, first sign-in merges both ways, another account's device asks,
// failures retry at growing intervals without blocking logging.

function memoryStorage(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  const adapter: KeyValueStorage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => void entries.set(key, value),
    removeItem: (key) => void entries.delete(key),
  };
  return { adapter, entries };
}

/** The real version 2 snapshot, migrated to version 3 by loading it. */
function storeFromFixture() {
  const { adapter } = memoryStorage({ [STORAGE_KEY]: JSON.stringify(v2Snapshot) });
  return createAppStore(createDebouncedStorage(createVersionedStorage(adapter), 0));
}

/**
 * A stand-in for Supabase that keeps the two database rules the client relies
 * on (the older copy is skipped, server_updated_at is stamped); the pgTAP tests
 * own those rules themselves.
 */
function fakeServer() {
  const tables = new Map<SyncTable, Map<string, SyncRow>>();
  let tick = Date.parse("2026-12-24T00:00:00.000Z");
  const calls: { op: "pull" | "push"; table: SyncTable }[] = [];
  const hooks: { fail?: (op: "pull" | "push", rows?: SyncRow[]) => SyncError | null } = {};
  const rowsOf = (table: SyncTable) => {
    if (!tables.has(table)) tables.set(table, new Map());
    return tables.get(table)!;
  };
  const keyOf = (table: SyncTable, row: SyncRow) =>
    table === "user_settings"
      ? "settings"
      : String(table === "exercise_notes" ? row.exercise_id : row.id);
  /** Postgres jsonb stores shorter keys first, so a step reads back as reps before percent. */
  const asJsonb = (row: SyncRow): SyncRow =>
    Array.isArray(row.warmup_scheme)
      ? {
          ...row,
          warmup_scheme: row.warmup_scheme.map((s: { percent: number; reps: string }) => ({
            reps: s.reps,
            percent: s.percent,
          })),
        }
      : row;
  const client: SyncClient = {
    async pull(table, after, limit) {
      calls.push({ op: "pull", table });
      const failure = hooks.fail?.("pull");
      if (failure) throw failure;
      return [...rowsOf(table).values()]
        .filter((row) => after === null || Date.parse(String(row.server_updated_at)) > Date.parse(after))
        .sort((a, b) => Date.parse(String(a.server_updated_at)) - Date.parse(String(b.server_updated_at)))
        .slice(0, limit);
    },
    async push(table, rows) {
      calls.push({ op: "push", table });
      const failure = hooks.fail?.("push", rows);
      if (failure) throw failure;
      for (const row of rows) {
        const key = keyOf(table, row);
        const old = rowsOf(table).get(key);
        if (old && Date.parse(String(row.updated_at)) < Date.parse(String(old.updated_at))) continue;
        tick += 1000;
        rowsOf(table).set(key, asJsonb({ ...row, deleted_at: row.deleted_at ?? null, server_updated_at: new Date(tick).toISOString() }));
      }
    },
  };
  return {
    client,
    calls,
    hooks,
    rows: (table: SyncTable) => [...rowsOf(table).values()],
    row: (table: SyncTable, key: string) => rowsOf(table).get(key),
    put: (table: SyncTable, row: SyncRow) => {
      tick += 1000;
      rowsOf(table).set(keyOf(table, row), asJsonb({ deleted_at: null, ...row, server_updated_at: new Date(tick).toISOString() }));
    },
  };
}

function setup(options: { blocked?: () => boolean } = {}) {
  const store = storeFromFixture();
  const server = fakeServer();
  const storage = memoryStorage();
  let clock = Date.parse("2026-12-24T10:00:00.000Z");
  const engine = createSyncEngine({
    store: {
      getState: () => store.getState(),
      setState: (patch) => store.setState(patch),
      subscribe: (listener) => store.subscribe(listener),
    },
    client: server.client,
    storage: storage.adapter,
    ready: () => Promise.resolve(),
    isBlocked: options.blocked ?? (() => false),
    now: () => clock,
  });
  return {
    store,
    server,
    storage,
    engine,
    advanceClock: (ms: number) => void (clock += ms),
  };
}

const ids = (records: { id: string }[]) => records.map((r) => r.id).sort();

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("row mapping", () => {
  it("round-trips every uploadable record of the migrated v2 snapshot", () => {
    const { store } = setup();
    const state = store.getState();
    for (const collection of COLLECTIONS) {
      const records = recordsOf(state, collection).filter((r) => isUploadable(collection, r));
      const rows = records.map((r) => toRow(collection, r));
      const back = recordsFromRows(collection, rows.map((row) => ({ ...row, server_updated_at: "x" })));
      const byId = (list: { id: string }[]) => [...list].sort((a, b) => a.id.localeCompare(b.id));
      expect(byId(back)).toEqual(byId(records));
    }
    // The fixture really exercises each table that can hold data.
    expect(recordsOf(state, "sessions").length).toBeGreaterThan(10);
    expect(recordsOf(state, "exercises").length).toBe(1);
    expect(recordsOf(state, "bodyweightEntries").length).toBe(1);
  });

  it("never marks the open workout or a built-in exercise for upload", () => {
    const { store } = setup();
    const state = store.getState();
    const open = state.sessions.find((s) => s.endedAt === null)!;
    expect(isUploadable("sessions", open)).toBe(false);
    const builtIn = state.exercises.find((e) => !e.isCustom)!;
    expect(isUploadable("exercises", builtIn)).toBe(false);
  });

  it("stores a note under its exercise id", () => {
    const row = toRow("exerciseNotes", { id: "guide:bench-press", text: "Pause", updatedAt: 5 } as never);
    expect(row).toMatchObject({ exercise_id: "guide:bench-press", body: "Pause" });
    expect(fromRow("exerciseNotes", { ...row, server_updated_at: "x" })).toMatchObject({
      id: "guide:bench-press",
      text: "Pause",
    });
  });
});

describe("merging downloaded records", () => {
  it("keeps the newer updatedAt per record without restamping, and ignores an older copy", () => {
    const { store } = setup();
    const state = store.getState();
    const a = state.folders[0];
    const b = state.sessions[1];
    const newerFolder = { ...a, name: "Renamed elsewhere", updatedAt: a.updatedAt + 5000 };
    const olderSession: Session = { ...b, dayName: "Stale", updatedAt: b.updatedAt - 1 };
    const { patch, accepted } = applyRemote(
      state,
      { folders: [newerFolder], sessions: [olderSession] },
      999,
    );
    expect(patch!.folders![0]).toEqual(newerFolder);
    expect(patch!.sessions).toBeUndefined();
    expect(accepted.folders![a.id]).toBe(newerFolder.updatedAt);
    expect(accepted.sessions).toEqual({});
  });

  it("moves a downloaded delete mark to the trash and a newer live copy back out of it", () => {
    const { store } = setup();
    const state = store.getState();
    const session = state.sessions.find((s) => s.endedAt !== null)!;
    const marked = { ...session, exercises: [], deletedAt: session.updatedAt + 10, updatedAt: session.updatedAt + 10 };
    const { patch } = applyRemote(state, { sessions: [marked] }, 1);
    expect(patch!.sessions!.some((s) => s.id === session.id)).toBe(false);
    expect(patch!.trash!.sessions).toEqual([marked]);

    const restored = { ...session, updatedAt: marked.updatedAt + 10 };
    const after = { ...state, ...patch } as typeof state;
    const back = applyRemote(after, { sessions: [restored] }, 2).patch!;
    expect(back.sessions!.some((s) => s.id === session.id)).toBe(true);
    expect(back.trash!.sessions).toEqual([]);
  });

  it("keeps the newer of two weigh-ins on one day and marks the other deleted", () => {
    const { store } = setup();
    const state = store.getState();
    const mine = state.bodyweightEntries[0];
    const theirs = { ...mine, id: "11111111-1111-4111-8111-111111111111", weight: 81, updatedAt: mine.updatedAt + 1000 };
    const { patch } = applyRemote(state, { bodyweightEntries: [theirs] }, 5000);
    expect(patch!.bodyweightEntries).toEqual([theirs]);
    expect(patch!.trash!.bodyweightEntries).toEqual([
      { ...mine, updatedAt: 5000, deletedAt: 5000 },
    ]);
  });
});

describe("syncing through the engine", () => {
  it("first sign-in merges both ways and leaves device-only data off the server", async () => {
    const { store, server, engine } = setup();
    const theirs = {
      id: "22222222-2222-4222-8222-222222222222",
      name: "Pull day (web)",
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-02T00:00:00.000Z",
    };
    server.put("routine_folders", theirs);

    await engine.signIn("user_a");

    const state = store.getState();
    expect(state.folders.map((f) => f.name)).toContain("Pull day (web)");
    const finished = state.sessions.filter((s) => s.endedAt !== null);
    expect(ids(server.rows("sessions") as never[])).toEqual(ids(finished));
    expect(server.rows("custom_exercises")).toHaveLength(1);
    expect(server.rows("user_settings")[0]).toMatchObject({ unit: "kg" });
    // Built-in exercises, the open workout, accent and corners are not uploaded.
    expect(JSON.stringify(server.rows("sessions"))).not.toContain(state.activeSessionId!);
    expect(JSON.stringify([...COLLECTIONS.map((c) => server.rows(TABLE[c])), server.rows("user_settings")])).not.toContain("amber");
    expect(engine.getStatus()).toMatchObject({ phase: "idle", pending: 0 });
  });

  it("uploads an open workout once it is finished, a few seconds after the change", async () => {
    const { store, server, engine } = setup();
    await engine.signIn("user_a");
    const openId = store.getState().activeSessionId!;
    expect(server.row("sessions", openId)).toBeUndefined();

    store.getState().finishSession(openId);
    await vi.advanceTimersByTimeAsync(2900);
    expect(server.row("sessions", openId)).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(server.row("sessions", openId)).toMatchObject({ ended_at: expect.any(String) });
  });

  it("uploads an edit and a delete mark, and skips a sync with nothing to send", async () => {
    const { store, server, engine, advanceClock } = setup();
    await engine.signIn("user_a");
    const pushes = () => server.calls.filter((c) => c.op === "push").length;
    const before = pushes();
    await engine.syncNow();
    expect(pushes()).toBe(before);

    const session = store.getState().sessions.find((s) => s.endedAt !== null)!;
    advanceClock(60_000);
    store.getState().deleteFinishedSession(session.id);
    await vi.advanceTimersByTimeAsync(3100);
    expect(server.row("sessions", session.id)).toMatchObject({ deleted_at: expect.any(String), exercises: [] });
  });

  it("keeps a newer remote copy as downloaded and uploads a newer local one over an older remote", async () => {
    const { store, server, engine, advanceClock } = setup();
    await engine.signIn("user_a");
    const folder = store.getState().folders[0];
    const remoteAt = folder.updatedAt + 60_000;
    server.put("routine_folders", {
      id: folder.id,
      name: "Edited on the web",
      created_at: new Date(folder.createdAt).toISOString(),
      updated_at: new Date(remoteAt).toISOString(),
    });
    await engine.syncNow();
    expect(store.getState().folders[0]).toMatchObject({ name: "Edited on the web", updatedAt: remoteAt });

    // An edit made here later than the web's wins and reaches the server.
    advanceClock(1);
    store.getState().renameFolder(folder.id, "Renamed here");
    const localAt = store.getState().folders[0].updatedAt;
    expect(localAt).toBeGreaterThan(remoteAt);
    await engine.syncNow();
    expect(server.row("routine_folders", folder.id)).toMatchObject({ name: "Renamed here" });
  });

  it("downloads another device's delete mark into the trash", async () => {
    const { store, server, engine } = setup();
    await engine.signIn("user_a");
    const day = store.getState().templateWorkouts[0];
    server.put("routine_days", {
      ...(server.row("routine_days", day.id) as SyncRow),
      exercises: [],
      updated_at: new Date(day.updatedAt + 5000).toISOString(),
      deleted_at: new Date(day.updatedAt + 5000).toISOString(),
    });
    await engine.syncNow();
    expect(store.getState().templateWorkouts.some((t) => t.id === day.id)).toBe(false);
    expect(store.getState().trash.templateWorkouts.map((t) => t.id)).toContain(day.id);
  });

  it("applies the account's newer settings, and a customized device uploads its own", async () => {
    const { store, server, engine, advanceClock } = setup();
    server.put("user_settings", {
      unit: "lb",
      warmup_scheme: [{ percent: 40, reps: "10" }],
      updated_at: "2026-12-30T00:00:00.000Z",
    });
    await engine.signIn("user_a");
    // The account's row is dated after this device's clock, so it wins over the device's kg.
    expect(store.getState().unit).toBe("lb");
    expect(store.getState().warmupScheme).toEqual([{ percent: 40, reps: "10" }]);

    advanceClock(10 * 24 * 3600 * 1000);
    store.getState().setUnit("kg");
    await vi.advanceTimersByTimeAsync(3100);
    expect(server.row("user_settings", "settings")).toMatchObject({ unit: "kg" });
  });

  it("does not let a never-customized device overwrite the account's settings", async () => {
    const store = storeFromFixture();
    store.setState({ unit: "lb", warmupScheme: [{ percent: 50, reps: "6-10" }, { percent: 80, reps: "2-6" }] });
    const server = fakeServer();
    server.put("user_settings", { unit: "kg", warmup_scheme: [], updated_at: "2026-01-01T00:00:00.000Z" });
    const engine = createSyncEngine({
      store: { getState: () => store.getState(), setState: (p) => store.setState(p), subscribe: (l) => store.subscribe(l) },
      client: server.client,
      storage: memoryStorage().adapter,
      ready: () => Promise.resolve(),
      isBlocked: () => false,
      now: () => Date.parse("2026-12-24T10:00:00.000Z"),
    });
    await engine.signIn("user_a");
    expect(store.getState().unit).toBe("kg");
    expect(server.row("user_settings", "settings")).toMatchObject({ unit: "kg" });
  });

  it("ignores an account settings row with warmup steps the app would not accept", async () => {
    const { store, server, engine } = setup();
    server.put("user_settings", {
      unit: "lb",
      warmup_scheme: [{ percent: 250, reps: "6" }],
      updated_at: "2026-12-30T00:00:00.000Z",
    });
    await engine.signIn("user_a");
    expect(store.getState().unit).toBe("kg");
    expect(store.getState().warmupScheme).toHaveLength(2);
  });

  it("stays quiet and keeps logging while offline, then syncs at growing intervals", async () => {
    const { store, server, engine } = setup();
    await engine.signIn("user_a");
    let offline = true;
    server.hooks.fail = () => (offline ? new SyncError("Failed to fetch", true) : null);

    const session = store.getState().sessions.find((s) => s.endedAt !== null)!;
    store.getState().deleteFinishedSession(session.id);
    expect(store.getState().sessions.some((s) => s.id === session.id)).toBe(false);

    await vi.advanceTimersByTimeAsync(3100);
    expect(engine.getStatus()).toMatchObject({ phase: "offline", pending: 1 });
    const attempts = () => server.calls.length;
    const first = attempts();
    await vi.advanceTimersByTimeAsync(retryDelayMs(1) + 10);
    expect(attempts()).toBeGreaterThan(first);
    expect(engine.getStatus().phase).toBe("offline");

    offline = false;
    await vi.advanceTimersByTimeAsync(retryDelayMs(2) + 10);
    expect(engine.getStatus()).toMatchObject({ phase: "idle", pending: 0 });
    expect(server.row("sessions", session.id)).toMatchObject({ deleted_at: expect.any(String) });
  });

  it("grows the retry wait from 5 seconds up to 5 minutes", () => {
    expect([1, 2, 3, 4].map(retryDelayMs)).toEqual([5000, 10_000, 20_000, 40_000]);
    expect(retryDelayMs(30)).toBe(300_000);
  });

  it("uploads the other rows when the database refuses one row's data", async () => {
    const { store, server, engine } = setup();
    const bad = store.getState().sessions.find((s) => s.endedAt !== null)!;
    server.hooks.fail = (op, rows) =>
      op === "push" && rows?.some((r) => r.id === bad.id)
        ? new SyncError("check violation", false, true)
        : null;
    await engine.signIn("user_a");
    expect(server.rows("sessions")).toHaveLength(
      store.getState().sessions.filter((s) => s.endedAt !== null).length - 1,
    );
    expect(engine.getStatus()).toMatchObject({ phase: "error", message: "1 change could not be uploaded." });
    // Signing out must warn about the change the card says is not uploaded.
    expect(engine.pendingChanges()).toBe(1);
  });

  it("does nothing while saving is off", async () => {
    let blocked = true;
    const { server, engine } = setup({ blocked: () => blocked });
    await engine.signIn("user_a");
    expect(server.calls).toEqual([]);
    expect(engine.getStatus().phase).toBe("blocked");
    blocked = false;
    engine.foreground();
    await vi.advanceTimersByTimeAsync(0);
    expect(server.calls.length).toBeGreaterThan(0);
  });

  it("sign-out stops syncing and keeps the data, and counts unsent changes first", async () => {
    const { store, server, engine } = setup();
    await engine.signIn("user_a");
    const count = store.getState().sessions.length;
    const session = store.getState().sessions.find((s) => s.endedAt !== null)!;
    store.getState().deleteFinishedSession(session.id);
    expect(engine.pendingChanges()).toBe(1);

    engine.signOut();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(server.row("sessions", session.id)?.deleted_at).toBeNull();
    expect(store.getState().sessions).toHaveLength(count - 1);
    expect(engine.getStatus().phase).toBe("off");
  });

  it("asks when the device last synced another account, then adds or replaces", async () => {
    const first = setup();
    await first.engine.signIn("user_a");
    // Same device storage, another account's cloud copy.
    const secondServer = fakeServer();
    secondServer.put("routine_folders", {
      id: "33333333-3333-4333-8333-333333333333",
      name: "Account B routine",
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-02T00:00:00.000Z",
    });
    const mk = () =>
      createSyncEngine({
        store: { getState: () => first.store.getState(), setState: (p) => first.store.setState(p), subscribe: (l) => first.store.subscribe(l) },
        client: secondServer.client,
        storage: first.storage.adapter,
        ready: () => Promise.resolve(),
        isBlocked: () => false,
        now: () => Date.parse("2026-12-24T11:00:00.000Z"),
      });

    const add = mk();
    await add.signIn("user_b");
    expect(add.getStatus().phase).toBe("needs-choice");
    expect(secondServer.calls).toEqual([]);
    await add.chooseAccountData("add");
    expect(first.store.getState().folders.map((f) => f.name)).toContain("Account B routine");
    expect(secondServer.rows("sessions").length).toBeGreaterThan(10);
    add.signOut();

    // Signing back in as the account that last synced needs no question.
    const again = mk();
    await again.signIn("user_b");
    expect(again.getStatus().phase).toBe("idle");
    again.signOut();

    const replaceDevice = setup();
    await replaceDevice.engine.signIn("user_a");
    const freshServer = fakeServer();
    freshServer.put("routine_folders", {
      id: "44444444-4444-4444-8444-444444444444",
      name: "Only mine",
      created_at: "2026-12-01T00:00:00.000Z",
      updated_at: "2026-12-02T00:00:00.000Z",
    });
    const other = createSyncEngine({
      store: { getState: () => replaceDevice.store.getState(), setState: (p) => replaceDevice.store.setState(p), subscribe: (l) => replaceDevice.store.subscribe(l) },
      client: freshServer.client,
      storage: replaceDevice.storage.adapter,
      ready: () => Promise.resolve(),
      isBlocked: () => false,
      now: () => Date.parse("2026-12-24T11:00:00.000Z"),
    });
    await other.signIn("user_c");
    await other.chooseAccountData("replace");
    const state = replaceDevice.store.getState();
    expect(state.folders.map((f) => f.name)).toEqual(["Only mine"]);
    expect(state.sessions.filter((s) => s.endedAt !== null)).toEqual([]);
    expect(state.sessions.some((s) => s.id === state.activeSessionId)).toBe(true);
    // Replacing is not a delete: nothing was uploaded to the new account.
    expect(freshServer.rows("sessions")).toEqual([]);
    expect(freshServer.rows("routine_folders")).toHaveLength(1);
  });

  it("makes an import the account's data by restamping it newer than the cloud copy", async () => {
    const { store, server, engine, advanceClock } = setup();
    await engine.signIn("user_a");
    advanceClock(3_600_000);
    engine.adoptReplacedData();
    await vi.advanceTimersByTimeAsync(10);
    const folder = store.getState().folders[0];
    expect(folder.updatedAt).toBe(Date.parse("2026-12-24T11:00:00.000Z"));
    expect(server.row("routine_folders", folder.id)).toMatchObject({
      updated_at: "2026-12-24T11:00:00.000Z",
    });
  });

  it("re-reads two minutes behind its cursor so a late commit is not missed", async () => {
    const { server, engine } = setup();
    await engine.signIn("user_a");
    await engine.syncNow(); // the first pull of each table sets its cursor
    const seen: (string | null)[] = [];
    const pull = server.client.pull;
    server.client.pull = (table, after, limit) => {
      if (table === "routine_folders") seen.push(after);
      return pull(table, after, limit);
    };
    const cursor = Date.parse(String(server.rows("routine_folders")[0].server_updated_at));
    await engine.syncNow();
    expect(Date.parse(seen[0]!)).toBe(cursor - PULL_OVERLAP_MS);
  });
});

describe("collections", () => {
  it("covers each table once", () => {
    const tables: Collection[] = COLLECTIONS;
    expect(new Set(tables.map((c) => TABLE[c])).size).toBe(6);
  });
});
