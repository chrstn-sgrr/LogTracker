import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  STORAGE_VERSION,
  createDebouncedStorage,
  isUuid,
  mergePersistedState,
  migratePersistedState,
  sanitizePersistedState,
} from "./persistence";
import type { PersistedState, Trash } from "./persistence";
import type { PersistStorage, StorageValue } from "zustand/middleware";

const KEPT_UUID = "3f2b8c1e-9d4a-4e6b-8a1c-5d7e9f0a1b2c";

/** A version 1 snapshot as the app saved it before UUID ids. */
function versionOneSnapshot(): PersistedState {
  // Typed loosely on purpose: older saves lack updatedAt and position.
  return {
    exercises: [
      {
        id: "lq3k9-abc123",
        name: "Trap Bar Deadlift",
        muscleGroup: "legs",
        isCustom: true,
        createdAt: 1,
      },
    ],
    sessions: [
      {
        id: "session-old",
        startedAt: 10,
        endedAt: null,
        exercises: [
          {
            id: "entry-old",
            exerciseId: "lq3k9-abc123",
            sets: [
              { id: "set-old", weight: 225, unit: "lb", reps: 5, done: true },
              { id: KEPT_UUID, weight: 135, unit: "lb", reps: 8, done: true },
            ],
          },
          {
            id: "entry-seed",
            exerciseId: "guide:bench-press",
            sets: [],
          },
        ],
      },
    ],
    activeSessionId: "session-old",
    restEndsAt: null,
    unit: "lb",
    accentId: "lime",
    roundedCorners: false,
    warmupScheme: [{ percent: 50, reps: "6-10" }],
    bodyweightEntries: [{ id: "bw-old", date: "2026-12-20", weight: 80, unit: "kg" }],
    folders: [{ id: "folder-old", name: "Upper / Lower", createdAt: 2 }],
    templateWorkouts: [
      {
        id: "day-old",
        name: "Upper A",
        folderId: "folder-old",
        createdAt: 3,
        exercises: [
          {
            id: "tentry-old",
            exerciseId: "lq3k9-abc123",
            sets: [{ id: "tset-old", weight: 0, unit: "lb", type: "working" }],
          },
        ],
      },
    ],
  } as unknown as PersistedState;
}

describe("version 2 id migration", () => {
  it("rewrites every non-UUID id and keeps every link", () => {
    const migrated = migratePersistedState(versionOneSnapshot(), 1);

    const custom = migrated.exercises[0];
    const session = migrated.sessions[0];
    const folder = migrated.folders[0];
    const day = migrated.templateWorkouts[0];

    const allIds = [
      custom.id,
      session.id,
      ...session.exercises.flatMap((e) => [e.id, ...e.sets.map((s) => s.id)]),
      folder.id,
      day.id,
      ...day.exercises.flatMap((e) => [e.id, ...e.sets.map((s) => s.id)]),
      migrated.bodyweightEntries[0].id,
    ];
    expect(allIds.every(isUuid)).toBe(true);
    expect(new Set(allIds).size).toBe(allIds.length);

    expect(migrated.activeSessionId).toBe(session.id);
    expect(session.exercises[0].exerciseId).toBe(custom.id);
    expect(day.folderId).toBe(folder.id);
    expect(day.exercises[0].exerciseId).toBe(custom.id);
  });

  it("leaves UUID ids and bundled exercise ids unchanged", () => {
    const migrated = migratePersistedState(versionOneSnapshot(), 1);
    const entries = migrated.sessions[0].exercises;

    expect(entries[0].sets[1].id).toBe(KEPT_UUID);
    expect(entries[1].exerciseId).toBe("guide:bench-press");
  });

  it("does not rewrite ids of a snapshot already at version 2", () => {
    const migrated = migratePersistedState(versionOneSnapshot(), 2);
    expect(migrated.sessions[0].id).toBe("session-old");
  });

  it("targets storage version 3", () => {
    expect(STORAGE_VERSION).toBe(3);
  });
});

describe("malformed saved records", () => {
  it("drops only the bad set and bad exercise, not their workout", () => {
    const state = {
      sessions: [
        {
          id: "s1",
          startedAt: 1,
          endedAt: 2,
          readiness: { sleep: "good" },
          exercises: [
            {
              id: "e1",
              exerciseId: "x",
              notes: "kept",
              sets: [
                { id: "a", weight: 100, unit: "lb", reps: 5, done: true },
                { id: "b", weight: "heavy", unit: "lb", reps: 5, done: true },
                { id: "c", weight: 105, unit: "lb", reps: 4, done: false },
              ],
            },
            { id: "e2", exerciseId: "y", sets: "oops" },
            { id: "e3", exerciseId: "z", sets: [] },
          ],
        },
        { id: "bad-session", startedAt: "yesterday", endedAt: null, exercises: [] },
      ],
    };

    const result = sanitizePersistedState(state);

    expect(result.sessions).toHaveLength(1);
    const [session] = result.sessions;
    expect(session.readiness).toEqual({ sleep: "good" });
    expect(session.exercises.map((e) => e.id)).toEqual(["e1", "e3"]);
    expect(session.exercises[0].notes).toBe("kept");
    expect(session.exercises[0].sets.map((s) => s.id)).toEqual(["a", "c"]);
  });

  it("keeps a workout's routine day id and drops a malformed one", () => {
    const base = { startedAt: 1, endedAt: null, exercises: [] };
    const result = sanitizePersistedState({
      sessions: [
        { ...base, id: "a", templateId: "day-1" },
        { ...base, id: "b", templateId: 7 },
      ],
    });
    expect(result.sessions.map((s) => s.templateId)).toEqual(["day-1", undefined]);
  });

  it("keeps a workout's day name snapshot and drops a malformed one", () => {
    const base = { startedAt: 1, endedAt: null, exercises: [] };
    const result = sanitizePersistedState({
      sessions: [
        { ...base, id: "a", dayName: "Upper A" },
        { ...base, id: "b", dayName: 7 },
      ],
    });
    expect(result.sessions.map((s) => s.dayName)).toEqual(["Upper A", undefined]);
  });

  it("drops only the bad routine exercise and set", () => {
    const result = sanitizePersistedState({
      templateWorkouts: [
        {
          id: "d1",
          name: "Upper A",
          folderId: "f1",
          createdAt: 1,
          exercises: [
            {
              id: "t1",
              exerciseId: "x",
              sets: [
                { id: "ok", weight: 0, unit: "lb" },
                { id: "bad", weight: 0, unit: "stone" },
              ],
            },
            { id: "t2", sets: [] },
          ],
        },
      ],
    });

    expect(result.templateWorkouts).toHaveLength(1);
    const [day] = result.templateWorkouts;
    expect(day.exercises.map((e) => e.id)).toEqual(["t1"]);
    expect(day.exercises[0].sets.map((s) => s.id)).toEqual(["ok"]);
  });
});

describe("debounced saves", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  function recordingStorage() {
    const writes: StorageValue<number>[] = [];
    const inner: PersistStorage<number> = {
      getItem: () => null,
      setItem: (_name, value) => {
        writes.push(value);
      },
      removeItem: () => undefined,
    };
    return { inner, writes };
  }

  it("writes once, with the latest snapshot, 500 ms after the last change", () => {
    const { inner, writes } = recordingStorage();
    const storage = createDebouncedStorage(inner, 500);

    storage.setItem("k", { state: 1, version: 2 });
    vi.advanceTimersByTime(300);
    storage.setItem("k", { state: 2, version: 2 });
    vi.advanceTimersByTime(300);
    expect(writes).toEqual([]);
    vi.advanceTimersByTime(200);

    expect(writes).toEqual([{ state: 2, version: 2 }]);
  });

  it("flush writes the pending snapshot immediately and only once", () => {
    const { inner, writes } = recordingStorage();
    const storage = createDebouncedStorage(inner, 500);

    storage.setItem("k", { state: 7, version: 2 });
    storage.flush();
    expect(writes).toEqual([{ state: 7, version: 2 }]);
    vi.advanceTimersByTime(1000);
    storage.flush();

    expect(writes).toHaveLength(1);
  });

  it("does not resurrect a snapshot after its key is removed", () => {
    const { inner, writes } = recordingStorage();
    const storage = createDebouncedStorage(inner, 500);

    storage.setItem("k", { state: 1, version: 2 });
    storage.removeItem("k");
    vi.advanceTimersByTime(1000);

    expect(writes).toEqual([]);
  });
});

// Captain's pick "bodyweight-reps": the exercise type lives in the bundled
// library, so saved data from before it needs no migration.
describe("exercise types after loading older saved data", () => {
  it("gives seeded exercises the guide's type without changing the saved shape", () => {
    const saved = versionOneSnapshot();
    expect(saved.exercises.every((e) => e.isCustom)).toBe(true);
    const merged = mergePersistedState(saved, {
      exercises: [],
    } as unknown as PersistedState & { trash: Trash });
    const byId = new Map(merged.exercises.map((e) => [e.id, e]));
    expect(byId.get("guide:pull-up")?.exerciseType).toBe("bodyweight_reps");
    expect(byId.get("guide:bench-press")?.exerciseType).toBe("weight_reps");
    expect(byId.get("lq3k9-abc123")?.exerciseType).toBeUndefined();
    expect(merged.sessions.map((s) => s.id)).toEqual(
      saved.sessions.map((s) => s.id),
    );
  });

});
