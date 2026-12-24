import { afterEach, describe, expect, it, vi } from "vitest";
import { parseBackup } from "./backup";
import { latestFinishedSession, lastPerformanceFor, newestFirst } from "./domain";
import {
  STORAGE_KEY,
  STORAGE_VERSION,
  createDebouncedStorage,
  createVersionedStorage,
  deviceKey,
  selectPersistedState,
  sessionsKey,
} from "./persistence";
import type { KeyValueStorage, PersistedState } from "./persistence";
import { createAppStore } from "./store";
import v2Snapshot from "./test-fixtures/v2-snapshot.json";
import type { Session } from "./types";

function memory(initial: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initial));
  const writes: string[] = [];
  const adapter: KeyValueStorage = {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      writes.push(key);
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
  };
  return { adapter, entries, writes };
}

const V2_RAW = JSON.stringify(v2Snapshot);

/** A store on sync storage, with its saves written at once. */
function openStore(adapter: KeyValueStorage) {
  const saves = createDebouncedStorage(createVersionedStorage(adapter), 0);
  return { store: createAppStore(saves), saves };
}

afterEach(() => {
  vi.useRealTimers();
});

// Goal: "A storage version 3 migration keeps every record and link".
describe("version 2 snapshot migration", () => {
  it("keeps every record and link, adds sync fields and positions", () => {
    const old = v2Snapshot.state;
    const { adapter } = memory({ [STORAGE_KEY]: V2_RAW });
    const { store } = openStore(adapter);
    const state = store.getState();

    expect(state.sessions.map((s) => s.id).sort()).toEqual(
      old.sessions.map((s) => s.id).sort(),
    );
    expect(state.activeSessionId).toBe(old.activeSessionId);
    expect(state.folders.map((f) => f.id)).toEqual(old.folders.map((f) => f.id));
    expect(state.templateWorkouts.map((t) => t.id)).toEqual(
      old.templateWorkouts.map((t) => t.id),
    );
    expect(state.templateWorkouts.map((t) => t.folderId)).toEqual(
      old.templateWorkouts.map((t) => t.folderId),
    );
    expect(state.bodyweightEntries).toHaveLength(old.bodyweightEntries.length);
    expect(state.exercises.filter((e) => e.isCustom).map((e) => e.id)).toEqual(
      old.exercises.map((e) => e.id),
    );
    // Every set of every workout survives.
    const setIds = (sessions: { exercises: { sets: { id: string }[] }[] }[]) =>
      sessions.flatMap((s) => s.exercises.flatMap((e) => e.sets.map((x) => x.id))).sort();
    expect(setIds(state.sessions)).toEqual(setIds(old.sessions));

    const finished = state.sessions.find((s) => s.endedAt !== null)!;
    expect(finished.updatedAt).toBe(finished.endedAt);
    const day = state.templateWorkouts[0];
    expect(day.exercises.map((e) => e.position)).toEqual(
      day.exercises.map((_, i) => i),
    );
    expect(state.templateWorkouts.filter((t) => t.folderId === day.folderId).map((t) => t.position)).toEqual([0, 1]);
    expect(state.trash.sessions).toEqual([]);
  });

  it("rewrites the snapshot as separate version 3 entries a new store reads back whole", () => {
    const { adapter, entries } = memory({ [STORAGE_KEY]: V2_RAW });
    const { store, saves } = openStore(adapter);
    saves.flush();
    const before = selectPersistedState(store.getState());

    const main = JSON.parse(entries.get(STORAGE_KEY)!);
    expect(main.version).toBe(STORAGE_VERSION);
    expect(main.state.sessions).toBeUndefined();
    expect(main.sessionYears).toEqual([2026]);
    expect(JSON.parse(entries.get(sessionsKey(STORAGE_KEY, 2026))!).sessions).toHaveLength(
      v2Snapshot.state.sessions.length,
    );
    expect(JSON.parse(entries.get(deviceKey(STORAGE_KEY))!).state).toEqual({
      activeSessionId: v2Snapshot.state.activeSessionId,
      restEndsAt: null,
      accentId: "amber",
      roundedCorners: false,
    });

    const reopened = openStore(memory(Object.fromEntries(entries)).adapter).store;
    expect(selectPersistedState(reopened.getState())).toEqual(before);
  });

  it("imports a version 2 backup file", () => {
    const backup = JSON.stringify({
      app: "logtracker",
      version: 2,
      exportedAt: "2026-12-01T00:00:00.000Z",
      state: v2Snapshot.state,
    });
    const parsed = parseBackup(backup);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.state.sessions).toHaveLength(v2Snapshot.state.sessions.length);
    expect(parsed.state.sessions.every((s) => typeof s.updatedAt === "number")).toBe(true);
    expect(parsed.summary.workouts).toBe(
      v2Snapshot.state.sessions.filter((s) => s.endedAt !== null).length,
    );
  });
});

function heavyYear(): PersistedState {
  // Six workouts a week for a year, each with 5 exercises of 5 sets.
  const sessions: Session[] = [];
  const start = new Date(2026, 0, 1, 7, 0).getTime();
  for (let n = 0; n < 6 * 52; n += 1) {
    const startedAt = start + Math.floor(n / 6) * 7 * 86_400_000 + (n % 6) * 86_400_000;
    sessions.push({
      id: crypto.randomUUID(),
      startedAt,
      endedAt: startedAt + 3_600_000,
      updatedAt: startedAt + 3_600_000,
      templateId: crypto.randomUUID(),
      dayName: "Upper body A",
      exercises: Array.from({ length: 5 }, (_, position) => ({
        id: crypto.randomUUID(),
        exerciseId: "guide:bench-press",
        machineBrand: "",
        notes: "",
        targetRepMin: 6,
        targetRepMax: 10,
        position,
        sets: Array.from({ length: 5 }, () => ({
          id: crypto.randomUUID(),
          weight: 187.5,
          unit: "lb" as const,
          reps: 8,
          done: true,
          type: "working" as const,
        })),
      })),
    });
  }
  return {
    exercises: [],
    sessions: sessions.reverse(),
    activeSessionId: null,
    restEndsAt: null,
    unit: "lb",
    accentId: "lime",
    roundedCorners: false,
    warmupScheme: [{ percent: 50, reps: "6-10" }],
    bodyweightEntries: [],
    folders: [],
    templateWorkouts: [],
    exerciseNotes: [],
  };
}

// Goal: "a seeded year of six 25-set workouts a week stays under 1.5 MB per entry".
describe("saved entry size", () => {
  it("keeps every entry of a heavy year under 1.5 MB", async () => {
    const { adapter, entries } = memory();
    const storage = createVersionedStorage(adapter);
    await storage.getItem(STORAGE_KEY);
    await storage.setItem(STORAGE_KEY, { state: heavyYear(), version: STORAGE_VERSION });

    const sizes = [...entries.entries()].map(([key, value]) => [key, value.length] as const);
    for (const [key, size] of sizes) expect(size, key).toBeLessThan(1_500_000);
    expect(entries.has(sessionsKey(STORAGE_KEY, 2026))).toBe(true);
    // The year really is large enough to make the bound meaningful.
    expect(entries.get(sessionsKey(STORAGE_KEY, 2026))!.length).toBeGreaterThan(500_000);
  });

  it("splits sessions into one entry per year and rewrites only a changed year", async () => {
    const state = heavyYear();
    state.sessions.push({
      ...state.sessions[0],
      id: crypto.randomUUID(),
      startedAt: new Date(2025, 11, 30).getTime(),
      endedAt: new Date(2025, 11, 30).getTime() + 1,
    });
    const { adapter, entries, writes } = memory();
    const storage = createVersionedStorage(adapter);
    await storage.getItem(STORAGE_KEY);
    await storage.setItem(STORAGE_KEY, { state, version: STORAGE_VERSION });
    expect(JSON.parse(entries.get(STORAGE_KEY)!).sessionYears).toEqual([2025, 2026]);

    writes.length = 0;
    const edited = {
      ...state,
      sessions: state.sessions.map((s, i) => (i === 0 ? { ...s, updatedAt: s.updatedAt + 1 } : s)),
    };
    await storage.setItem(STORAGE_KEY, { state: edited, version: STORAGE_VERSION });
    expect(writes).toEqual([sessionsKey(STORAGE_KEY, 2026)]);
  });
});

// Goal: "device-only values (rest end, open workout, accent, corners) save apart from records".
describe("device-only values", () => {
  it("save in their own entry without rewriting records", () => {
    const { adapter, writes } = memory({ [STORAGE_KEY]: V2_RAW });
    const { store, saves } = openStore(adapter);
    saves.flush();
    writes.length = 0;

    store.getState().startRest(90, 1_000);
    saves.flush();
    expect(writes).toEqual([deviceKey(STORAGE_KEY)]);
  });
});

// Goal: "nothing saves before stored data has loaded ... a tap before load saves nothing".
describe("load gate", () => {
  function slowStorage(raw: Record<string, string>) {
    const entries = new Map(Object.entries(raw));
    const writes: string[] = [];
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const adapter: KeyValueStorage = {
      getItem: async (key) => {
        await gate;
        return entries.get(key) ?? null;
      },
      setItem: async (key, value) => {
        writes.push(key);
        entries.set(key, value);
      },
      removeItem: async (key) => {
        entries.delete(key);
      },
    };
    return { adapter, entries, writes, release };
  }

  it("saves nothing for a change made before saved data loads", async () => {
    const slow = slowStorage({ [STORAGE_KEY]: V2_RAW });
    const saves = createDebouncedStorage(createVersionedStorage(slow.adapter), 0);
    const store = createAppStore(saves);

    store.getState().addFolder("Tapped too early");
    store.getState().setUnit("kg");
    saves.flush();
    expect(slow.writes).toEqual([]);

    slow.release();
    await new Promise((resolve) => store.persist.onFinishHydration(resolve));
    expect(store.getState().sessions).toHaveLength(v2Snapshot.state.sessions.length);
    await vi.waitFor(() => expect(slow.writes.length).toBeGreaterThan(0));
    const history = JSON.parse(slow.entries.get(sessionsKey(STORAGE_KEY, 2026))!);
    expect(history.sessions).toHaveLength(v2Snapshot.state.sessions.length);
  });

  it("keeps saving off when saved data cannot be read", async () => {
    const writes: string[] = [];
    const adapter: KeyValueStorage = {
      getItem: () => Promise.reject(new Error("disk unreadable")),
      setItem: async (key) => {
        writes.push(key);
      },
      removeItem: async () => undefined,
    };
    const saves = createDebouncedStorage(createVersionedStorage(adapter), 0);
    const store = createAppStore(saves);
    await new Promise((resolve) => store.persist.onFinishHydration(resolve));

    store.getState().addFolder("After a failed read");
    saves.flush();
    await Promise.resolve();
    expect(writes).toEqual([]);
  });

  it("reports an unreadable block and lets Replace data restore saving", async () => {
    const reasons: (string | null)[] = [];
    const entries = new Map<string, string>();
    let failing = true;
    const adapter: KeyValueStorage = {
      getItem: async (key) => {
        if (failing) throw new Error("disk unreadable");
        return entries.get(key) ?? null;
      },
      setItem: async (key, value) => {
        entries.set(key, value);
      },
      removeItem: async () => undefined,
    };
    const saves = createDebouncedStorage(
      createVersionedStorage(adapter, { onWriteBlock: (r) => reasons.push(r) }),
      0,
    );
    const store = createAppStore(saves);
    await new Promise((resolve) => store.persist.onFinishHydration(resolve));
    expect(reasons).toEqual(["unreadable"]);

    failing = false;
    store.getState().replaceData(selectPersistedState(store.getState()));
    saves.flush();
    await vi.waitFor(() => expect(entries.has(STORAGE_KEY)).toBe(true));
    expect(reasons).toEqual(["unreadable", null]);
  });

  it("keeps saving off when a year entry the main entry lists is missing", async () => {
    const seeded = memory({ [STORAGE_KEY]: V2_RAW });
    openStore(seeded.adapter).saves.flush();
    seeded.entries.delete(sessionsKey(STORAGE_KEY, 2026));
    seeded.writes.length = 0;

    const { store, saves } = openStore(seeded.adapter);
    store.getState().addFolder("Would overwrite history");
    saves.flush();
    expect(seeded.writes).toEqual([]);
  });
});

// Goal: "a snapshot from a newer app version shows a banner saying changes are not saved";
// "Replace data still lifts the newer-version write guard (LOGT-16)".
describe("newer version snapshot", () => {
  it("reports the block, writes nothing, and lifts it on replace", () => {
    const calls: (string | null)[] = [];
    const { adapter, entries, writes } = memory({
      [STORAGE_KEY]: JSON.stringify({ version: STORAGE_VERSION + 1, state: { unit: "kg" } }),
    });
    const saves = createDebouncedStorage(
      createVersionedStorage(adapter, { onWriteBlock: (r) => calls.push(r) }),
      0,
    );
    const store = createAppStore(saves);
    expect(calls).toEqual(["newer-version"]);

    store.getState().setUnit("kg");
    saves.flush();
    expect(writes).toEqual([]);
    expect(JSON.parse(entries.get(STORAGE_KEY)!).version).toBe(STORAGE_VERSION + 1);

    store.getState().replaceData(selectPersistedState(store.getState()));
    saves.flush();
    expect(calls).toEqual(["newer-version", null]);
    expect(JSON.parse(entries.get(STORAGE_KEY)!).version).toBe(STORAGE_VERSION);
  });
});

// Goal: "deletes become marks hidden from every view" and "soft-deleted records stay hidden everywhere".
describe("delete marks", () => {
  function finishedWorkout(store: ReturnType<typeof createAppStore>, at: number) {
    vi.setSystemTime(at);
    const id = store.getState().startSession();
    vi.setSystemTime(at + 3_600_000);
    store.getState().finishSession(id);
    return id;
  }

  it("hides a deleted workout everywhere but keeps its mark in the saved data", () => {
    vi.useFakeTimers();
    const { adapter } = memory();
    const { store, saves } = openStore(adapter);
    const older = finishedWorkout(store, new Date(2026, 5, 1).getTime());
    const newer = finishedWorkout(store, new Date(2026, 5, 3).getTime());

    vi.setSystemTime(new Date(2026, 5, 4).getTime());
    store.getState().deleteFinishedSession(newer);
    saves.flush();

    const state = store.getState();
    expect(state.sessions.map((s) => s.id)).toEqual([older]);
    expect(latestFinishedSession(state.sessions)?.id).toBe(older);
    const saved = selectPersistedState(state);
    expect(saved.sessions.find((s) => s.id === newer)).toMatchObject({
      deletedAt: new Date(2026, 5, 4).getTime(),
      updatedAt: new Date(2026, 5, 4).getTime(),
      exercises: [],
    });
  });

  it("stays hidden after reloading and in the backup summary", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 1).getTime());
    const { adapter, entries } = memory();
    const { store, saves } = openStore(adapter);
    const keep = finishedWorkout(store, new Date(2026, 5, 1).getTime());
    const gone = finishedWorkout(store, new Date(2026, 5, 2).getTime());
    const folderId = store.getState().addFolder("Old split");
    const dayId = store.getState().addTemplateWorkout(folderId, "Day one");
    store.getState().addCustomExercise("Garage Press", "shoulders");
    const customId = store.getState().exercises.find((e) => e.isCustom)!.id;
    store.getState().deleteFinishedSession(gone);
    store.getState().deleteFolder(folderId);
    store.getState().deleteCustomExercise(customId);
    saves.flush();

    const reopened = openStore(memory(Object.fromEntries(entries)).adapter).store.getState();
    expect(reopened.sessions.map((s) => s.id)).toEqual([keep]);
    expect(reopened.folders).toEqual([]);
    expect(reopened.templateWorkouts).toEqual([]);
    expect(reopened.exercises.some((e) => e.isCustom)).toBe(false);

    const saved = selectPersistedState(reopened);
    expect(saved.folders.map((f) => [f.id, f.deletedAt !== undefined])).toEqual([[folderId, true]]);
    expect(saved.templateWorkouts.map((t) => [t.id, t.deletedAt !== undefined])).toEqual([[dayId, true]]);
    expect(saved.exercises.map((e) => [e.id, e.deletedAt !== undefined])).toEqual([[customId, true]]);
    expect(saved.sessions.filter((s) => s.deletedAt !== undefined).map((s) => s.id)).toEqual([gone]);

    const parsed = parseBackup(JSON.stringify({ app: "logtracker", version: STORAGE_VERSION, state: saved }));
    expect(parsed.ok && parsed.summary).toMatchObject({
      workouts: 1,
      routineDays: 0,
      folders: 0,
      customExercises: 0,
    });
  });

  it("discarding an open workout marks it and clears the open workout", () => {
    vi.useFakeTimers();
    const { store } = openStore(memory().adapter);
    const id = store.getState().startSession();
    store.getState().discardSession(id);
    expect(store.getState().sessions).toEqual([]);
    expect(store.getState().activeSessionId).toBeNull();
    expect(store.getState().trash.sessions.map((s) => s.id)).toEqual([id]);
  });

  it("does not let a marked open workout come back as the open workout on load", () => {
    const { adapter } = memory({ [STORAGE_KEY]: V2_RAW });
    const state = v2Snapshot.state;
    const marked = {
      ...state,
      sessions: state.sessions.map((s) =>
        s.id === state.activeSessionId ? { ...s, deletedAt: 5, updatedAt: 5 } : s,
      ),
    };
    adapter.setItem(STORAGE_KEY, JSON.stringify({ version: 2, state: marked }));
    const loaded = openStore(adapter).store.getState();
    expect(loaded.activeSessionId).toBeNull();
    expect(loaded.sessions.some((s) => s.id === state.activeSessionId)).toBe(false);
  });
});

// Goal: every changed record carries a newer updatedAt.
describe("updatedAt", () => {
  it("changes only on records an action touched", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 5, 1).getTime());
    const { store } = openStore(memory().adapter);
    const folderA = store.getState().addFolder("A");
    const folderB = store.getState().addFolder("B");

    vi.setSystemTime(new Date(2026, 5, 2).getTime());
    store.getState().renameFolder(folderA, "A2");
    const [a, b] = ["A", "B"].map((_, i) => store.getState().folders[i]);
    expect(a.updatedAt).toBe(new Date(2026, 5, 2).getTime());
    expect(b.updatedAt).toBe(new Date(2026, 5, 1).getTime());
    expect([a.id, b.id]).toEqual([folderA, folderB]);
  });
});

// Goal: "last and latest reads sort by start time instead of array order".
describe("start-time ordering", () => {
  const session = (id: string, startedAt: number, sets: number): Session => ({
    id,
    startedAt,
    endedAt: startedAt + 1,
    updatedAt: startedAt,
    exercises: [
      {
        id: `${id}-e`,
        exerciseId: "guide:bench-press",
        position: 0,
        sets: [{ id: `${id}-s`, weight: sets, unit: "lb", reps: 5, done: true }],
      },
    ],
  });

  it("reads the last performance and latest workout whatever the array order", () => {
    const scrambled = [session("mid", 200, 100), session("old", 100, 90), session("new", 300, 110)];
    expect(lastPerformanceFor("guide:bench-press", scrambled)?.id).toBe("new-e");
    expect(lastPerformanceFor("guide:bench-press", scrambled, 300)?.id).toBe("mid-e");
    expect(latestFinishedSession(scrambled)?.id).toBe("new");
    expect(newestFirst(scrambled).map((s) => s.id)).toEqual(["new", "mid", "old"]);
  });

  it("loads saved workouts newest first even when the file lists them oldest first", () => {
    const state = {
      ...v2Snapshot.state,
      sessions: [...v2Snapshot.state.sessions].reverse(),
    };
    const { adapter } = memory({ [STORAGE_KEY]: JSON.stringify({ version: 2, state }) });
    const loaded = openStore(adapter).store.getState().sessions;
    expect(loaded.map((s) => s.startedAt)).toEqual(
      loaded.map((s) => s.startedAt).sort((a, b) => b - a),
    );
  });
});

// Goal: "days and exercises carry explicit positions".
describe("positions", () => {
  it("renumber on move, remove and add, and load in position order", () => {
    const { adapter, entries } = memory();
    const { store, saves } = openStore(adapter);
    const actions = store.getState();
    const folder = actions.addFolder("Split");
    const first = actions.addTemplateWorkout(folder, "First");
    const second = actions.addTemplateWorkout(folder, "Second");
    for (const id of ["guide:bench-press", "guide:barbell-row", "guide:deadlift"]) {
      actions.addExerciseToTemplate(first, id);
    }
    const [a, b, c] = store.getState().templateWorkouts[0].exercises;
    actions.moveExerciseInTemplate(first, c.id, -1);
    actions.moveTemplateWorkout(second, -1);
    actions.removeExerciseFromTemplate(first, a.id);
    saves.flush();

    const days = store.getState().templateWorkouts;
    expect(days.map((d) => [d.name, d.position])).toEqual([["Second", 0], ["First", 1]]);
    const exercises = days.find((d) => d.id === first)!.exercises;
    expect(exercises.map((e) => [e.id, e.position])).toEqual([[c.id, 0], [b.id, 1]]);

    const reopened = openStore(memory(Object.fromEntries(entries)).adapter).store.getState();
    expect(reopened.templateWorkouts.map((d) => d.name)).toEqual(["Second", "First"]);
    expect(reopened.templateWorkouts[1].exercises.map((e) => e.id)).toEqual([c.id, b.id]);
  });
});
