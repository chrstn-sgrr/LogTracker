import { DEFAULT_WARMUP_SCHEME } from "../domain";
import type { WarmupStep } from "../domain";
import { sanitizePersistedState } from "../persistence";
import type { KeyValueStorage } from "../persistence";
import { createSeedExercises } from "../seed";
import type { Unit } from "../types";
import {
  emptyAccountSync,
  loadAccountSync,
  loadDeviceSync,
  saveAccountSync,
  saveDeviceSync,
} from "./account-state";
import type { AccountSync } from "./account-state";
import { applyRemote, recordsFromRows, recordsOf } from "./merge";
import type { RecordsState } from "./merge";
import { COLLECTIONS, TABLE, isUploadable, toRow } from "./rows";
import type { Collection, StampedRecord, SyncRow, SyncTable } from "./rows";

/** The network side of a sync: what Supabase is asked, nothing about the app's data. */
export interface SyncClient {
  /** Rows with server_updated_at after `after`, oldest first. */
  pull(table: SyncTable, after: string | null, limit: number): Promise<SyncRow[]>;
  push(table: SyncTable, rows: SyncRow[]): Promise<void>;
}

export class SyncError extends Error {
  constructor(
    message: string,
    /** Cannot reach the server: offline, a dropped connection, a timeout. */
    readonly network: boolean,
    /** The database refused this row's data (a check or type error), so it can never upload as it is. */
    readonly rejectable = false,
  ) {
    super(message);
  }
}

/** What the store holds that the sync reads and writes. */
export interface SyncedState extends RecordsState {
  unit: Unit;
  warmupScheme: WarmupStep[];
}

export interface SyncStore {
  getState: () => SyncedState;
  setState: (patch: Partial<SyncedState>) => void;
  subscribe: (listener: () => void) => () => void;
}

export type SyncPhase =
  | "off"
  | "idle"
  | "syncing"
  | "offline"
  | "error"
  | "needs-choice"
  | "blocked";

export interface SyncStatus {
  phase: SyncPhase;
  lastSyncedAt: number | null;
  /** Changes made on this device that the account does not hold yet. */
  pending: number;
  message: string | null;
}

export interface SyncDeps {
  store: SyncStore;
  client: SyncClient;
  storage: KeyValueStorage;
  /** Resolves once the saved snapshot has been read into the store. */
  ready: () => Promise<void>;
  /** True while saving is off (the not-saved banner), when syncing would race a snapshot it cannot write. */
  isBlocked: () => boolean;
  now?: () => number;
}

const PAGE_SIZE = 500;
const PUSH_BATCH = 25;
/** Re-read this far behind the cursor so a row committed late is not missed. */
export const PULL_OVERLAP_MS = 2 * 60 * 1000;
/** A change waits this long, so a burst of logging becomes one upload. */
export const CHANGE_DELAY_MS = 3000;

/** Retry waits grow 5 s, 10 s, 20 s ... and stop growing at five minutes. */
export function retryDelayMs(failures: number): number {
  return Math.min(5000 * 2 ** Math.max(0, failures - 1), 5 * 60 * 1000);
}

const settingsSig = (state: SyncedState) =>
  JSON.stringify([state.unit, state.warmupScheme]);
const DEFAULT_SETTINGS_SIG = JSON.stringify(["lb", DEFAULT_WARMUP_SCHEME]);

/** Field by field: jsonb returns object keys in its own order, so serialized text differs. */
function sameSteps(steps: WarmupStep[], raw: unknown): boolean {
  return (
    Array.isArray(raw) &&
    raw.length === steps.length &&
    raw.every(
      (step, i) =>
        step?.percent === steps[i].percent && step?.reps === steps[i].reps,
    )
  );
}

class Abandoned extends Error {}

export function createSyncEngine(deps: SyncDeps) {
  const now = deps.now ?? Date.now;
  const { store, client, storage } = deps;

  let userId: string | null = null;
  let account: AccountSync | null = null;
  let epoch = 0;
  let running: Promise<void> | null = null;
  let again = false;
  let failures = 0;
  let changeTimer: ReturnType<typeof setTimeout> | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let unsubscribe: (() => void) | null = null;
  /** Rows the database refused for their data; kept out of later uploads until Try again. */
  let rejected = new Set<string>();

  let status: SyncStatus = {
    phase: "off",
    lastSyncedAt: null,
    pending: 0,
    message: null,
  };
  const listeners = new Set<() => void>();
  function setStatus(patch: Partial<SyncStatus>) {
    status = { ...status, ...patch };
    listeners.forEach((listener) => listener());
  }

  const clearTimers = () => {
    if (changeTimer) clearTimeout(changeTimer);
    if (retryTimer) clearTimeout(retryTimer);
    changeTimer = retryTimer = null;
  };

  function stillSignedIn(mine: number) {
    if (epoch !== mine) throw new Abandoned();
  }

  /** Stamp a change to the unit or warmup steps, which carry no timestamp of their own. */
  function refreshSettingsStamp(acc: AccountSync) {
    const sig = settingsSig(store.getState());
    if (!acc.settings) {
      acc.settings = {
        sig,
        // A device nobody has customized must not overwrite the account's choice.
        updatedAt: sig === DEFAULT_SETTINGS_SIG ? 0 : now(),
        synced: null,
      };
    } else if (acc.settings.sig !== sig) {
      acc.settings = { ...acc.settings, sig, updatedAt: now() };
    }
  }

  function pendingRecords(acc: AccountSync, collection: Collection) {
    return recordsOf(store.getState(), collection).filter(
      (record) =>
        acc.synced[collection][record.id] !== record.updatedAt &&
        isUploadable(collection, record) &&
        !rejected.has(`${collection}:${record.id}:${record.updatedAt}`),
    );
  }

  function settingsPending(acc: AccountSync) {
    const s = acc.settings;
    return s !== null && s.updatedAt > 0 && s.updatedAt !== s.synced;
  }

  function countPending(): number {
    if (!account) return 0;
    refreshSettingsStamp(account);
    return (
      COLLECTIONS.reduce(
        (sum, collection) => sum + pendingRecords(account!, collection).length,
        0,
      ) + (settingsPending(account) ? 1 : 0)
    );
  }

  async function pullTable(table: SyncTable, cursor: string | undefined) {
    let after = cursor
      ? new Date(Date.parse(cursor) - PULL_OVERLAP_MS).toISOString()
      : null;
    const rows: SyncRow[] = [];
    for (;;) {
      const page = await client.pull(table, after, PAGE_SIZE);
      rows.push(...page);
      if (page.length < PAGE_SIZE) break;
      const next = String(page[page.length - 1].server_updated_at);
      if (after !== null && Date.parse(next) <= Date.parse(after)) break;
      after = next;
    }
    let newest = cursor;
    for (const row of rows) {
      const at = String(row.server_updated_at);
      if (!newest || Date.parse(at) > Date.parse(newest)) newest = at;
    }
    return { rows, cursor: newest };
  }

  async function pullAll(acc: AccountSync, mine: number) {
    for (const collection of COLLECTIONS) {
      const { rows, cursor } = await pullTable(
        TABLE[collection],
        acc.cursors[collection],
      );
      stillSignedIn(mine);
      const { patch, accepted } = applyRemote(
        store.getState(),
        { [collection]: recordsFromRows(collection, rows) },
        now(),
      );
      if (patch) store.setState(patch);
      Object.assign(acc.synced[collection], accepted[collection]);
      if (cursor) acc.cursors[collection] = cursor;
    }

    const { rows, cursor } = await pullTable("user_settings", acc.cursors.settings);
    stillSignedIn(mine);
    const row = rows[0];
    const remoteAt = row ? Date.parse(String(row.updated_at)) : NaN;
    refreshSettingsStamp(acc);
    if (row && Number.isFinite(remoteAt) && acc.settings) {
      const clean = sanitizePersistedState({
        unit: row.unit,
        warmupScheme: row.warmup_scheme,
      });
      // The sanitizer falls back to defaults for what it rejects; a row that
      // changes under it is malformed, so it is ignored rather than applied.
      const valid =
        clean.unit === row.unit &&
        sameSteps(clean.warmupScheme, row.warmup_scheme);
      if (valid && remoteAt > acc.settings.updatedAt) {
        store.setState({ unit: clean.unit, warmupScheme: clean.warmupScheme });
        acc.settings = {
          sig: settingsSig(store.getState()),
          updatedAt: remoteAt,
          synced: remoteAt,
        };
      } else if (valid && remoteAt === acc.settings.updatedAt) {
        acc.settings.synced = remoteAt;
      }
    }
    if (cursor) acc.cursors.settings = cursor;
  }

  async function pushChunk(
    collection: Collection,
    acc: AccountSync,
    items: StampedRecord[],
  ): Promise<void> {
    const table = TABLE[collection];
    try {
      await client.push(table, items.map((item) => toRow(collection, item)));
      for (const item of items) acc.synced[collection][item.id] = item.updatedAt;
    } catch (error) {
      if (!(error instanceof SyncError) || !error.rejectable) throw error;
      if (items.length > 1) {
        // Find the row the database refuses; the others still upload.
        for (const item of items) await pushChunk(collection, acc, [item]);
        return;
      }
      const [item] = items;
      rejected.add(`${collection}:${item.id}:${item.updatedAt}`);
    }
  }

  async function pushAll(acc: AccountSync, mine: number) {
    for (const collection of COLLECTIONS) {
      const items = pendingRecords(acc, collection);
      for (let i = 0; i < items.length; i += PUSH_BATCH) {
        await pushChunk(collection, acc, items.slice(i, i + PUSH_BATCH));
        stillSignedIn(mine);
      }
      if (items.length > 0) await saveAccountSync(storage, userId!, acc);
    }
    refreshSettingsStamp(acc);
    if (settingsPending(acc) && acc.settings) {
      const state = store.getState();
      await client.push("user_settings", [
        {
          unit: state.unit,
          warmup_scheme: state.warmupScheme,
          updated_at: new Date(acc.settings.updatedAt).toISOString(),
        },
      ]);
      acc.settings.synced = acc.settings.updatedAt;
    }
  }

  async function cycleOnce(mine: number) {
    if (deps.isBlocked()) {
      setStatus({
        phase: "blocked",
        message: "Sync is paused while this device is not saving.",
      });
      return;
    }
    const acc = account;
    if (!acc) return;
    setStatus({ phase: "syncing", message: null });
    try {
      await pullAll(acc, mine);
      await pushAll(acc, mine);
      stillSignedIn(mine);
      acc.lastSyncedAt = now();
      await saveAccountSync(storage, userId!, acc);
      failures = 0;
      const refused = rejected.size;
      setStatus({
        phase: refused > 0 ? "error" : "idle",
        lastSyncedAt: acc.lastSyncedAt,
        pending: countPending(),
        message:
          refused > 0
            ? `${refused} ${refused === 1 ? "change" : "changes"} could not be uploaded.`
            : null,
      });
    } catch (error) {
      if (error instanceof Abandoned) return;
      failures += 1;
      const offline = error instanceof SyncError && error.network;
      setStatus({
        phase: offline ? "offline" : "error",
        pending: countPending(),
        message: offline
          ? "You are offline. Changes upload when you reconnect."
          : "Sync hit a problem.",
      });
      retryTimer = setTimeout(() => void runCycle(), retryDelayMs(failures));
      await saveAccountSync(storage, userId!, acc).catch(() => {});
    }
  }

  /** One sync at a time; a request made during one runs again right after it. */
  function runCycle(): Promise<void> {
    if (!userId || !account || status.phase === "needs-choice") {
      return Promise.resolve();
    }
    if (running) {
      again = true;
      return running;
    }
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
    const mine = epoch;
    running = (async () => {
      try {
        do {
          again = false;
          await cycleOnce(mine);
        } while (again && epoch === mine);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  function watchChanges() {
    unsubscribe?.();
    unsubscribe = store.subscribe(() => {
      if (changeTimer) clearTimeout(changeTimer);
      changeTimer = setTimeout(() => {
        changeTimer = null;
        if (!account || status.phase === "needs-choice") return;
        const pending = countPending();
        setStatus({ pending });
        if (pending > 0) void runCycle();
      }, CHANGE_DELAY_MS);
    });
  }

  async function claimDevice(id: string) {
    await saveDeviceSync(storage, { accountId: id });
  }

  function hasLocalData(): boolean {
    const state = store.getState();
    return COLLECTIONS.some((c) => recordsOf(state, c).length > 0);
  }

  async function begin(id: string, mine: number, fresh: boolean) {
    account = fresh ? emptyAccountSync() : await loadAccountSync(storage, id);
    stillSignedIn(mine);
    await claimDevice(id);
    setStatus({
      phase: "idle",
      lastSyncedAt: account.lastSyncedAt,
      pending: 0,
      message: null,
    });
    watchChanges();
    await runCycle();
  }

  return {
    getStatus: () => status,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    /** A person is signed in: sync now, or ask first when this device last synced another account. */
    async signIn(id: string) {
      if (userId === id) {
        await runCycle();
        return;
      }
      this.signOut();
      userId = id;
      const mine = ++epoch;
      setStatus({ phase: "syncing", message: null });
      try {
        await deps.ready();
        stillSignedIn(mine);
        const device = await loadDeviceSync(storage);
        stillSignedIn(mine);
        if (
          device.accountId !== null &&
          device.accountId !== id &&
          hasLocalData()
        ) {
          setStatus({ phase: "needs-choice", message: null });
          return;
        }
        await begin(id, mine, false);
      } catch (error) {
        if (!(error instanceof Abandoned)) {
          setStatus({ phase: "error", message: "Sync hit a problem." });
        }
      }
    },

    /** Local data stays; only the sync stops. */
    signOut() {
      epoch += 1;
      userId = null;
      account = null;
      again = false;
      failures = 0;
      rejected = new Set();
      clearTimers();
      unsubscribe?.();
      unsubscribe = null;
      setStatus({ phase: "off", pending: 0, message: null });
    },

    /** Answer to a device last synced with another account. */
    async chooseAccountData(choice: "add" | "replace") {
      const id = userId;
      if (!id || status.phase !== "needs-choice") return;
      const mine = epoch;
      if (choice === "replace") {
        const open = store
          .getState()
          .sessions.filter((s) => s.endedAt === null);
        store.setState({
          exercises: createSeedExercises(),
          sessions: open,
          folders: [],
          templateWorkouts: [],
          bodyweightEntries: [],
          exerciseNotes: [],
          unit: "lb",
          warmupScheme: DEFAULT_WARMUP_SCHEME.map((step) => ({ ...step })),
          trash: {
            exercises: [],
            sessions: [],
            folders: [],
            templateWorkouts: [],
            bodyweightEntries: [],
            exerciseNotes: [],
          },
        });
      }
      try {
        await begin(id, mine, true);
      } catch (error) {
        if (!(error instanceof Abandoned)) {
          setStatus({ phase: "error", message: "Sync hit a problem." });
        }
      }
    },

    /** Sync now, and Try again: forget refused rows and any wait. */
    async syncNow() {
      rejected = new Set();
      failures = 0;
      await runCycle();
    },

    /** The app came back to the front, or the network came back. */
    foreground() {
      void runCycle();
    },

    /** Changes the account does not hold yet, for the sign-out warning. */
    pendingChanges: () => countPending() + rejected.size,

    /**
     * After Replace data while signed in: the imported records become the
     * account's data, so every one is stamped as edited now and wins.
     */
    adoptReplacedData() {
      if (!account) return;
      const at = now();
      const state = store.getState();
      const restamp = <T extends StampedRecord>(items: T[]) =>
        items.map((item) => ({ ...item, updatedAt: at }));
      store.setState({
        exercises: state.exercises.map((e) =>
          e.isCustom ? { ...e, updatedAt: at } : e,
        ),
        sessions: restamp(state.sessions),
        folders: restamp(state.folders),
        templateWorkouts: restamp(state.templateWorkouts),
        bodyweightEntries: restamp(state.bodyweightEntries),
        exerciseNotes: restamp(state.exerciseNotes),
      });
      account.settings = {
        sig: settingsSig(store.getState()),
        updatedAt: at,
        synced: account.settings?.synced ?? null,
      };
      void runCycle();
    },

    isSignedIn: () => userId !== null,
  };
}

export type SyncEngine = ReturnType<typeof createSyncEngine>;
