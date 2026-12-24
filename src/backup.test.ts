import { describe, expect, it } from "vitest";
import {
  backupFileName,
  parseBackup,
  serializeBackup,
} from "./backup";
import {
  STORAGE_VERSION,
  createDebouncedStorage,
  createVersionedStorage,
  selectPersistedState,
} from "./persistence";
import type { KeyValueStorage } from "./persistence";
import { createAppStore } from "./store";

function memoryStorage(): KeyValueStorage {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
  };
}

function seededStore() {
  const store = createAppStore(createVersionedStorage(memoryStorage()));
  const s = store.getState();
  s.addCustomExercise("Trap Bar Deadlift", "legs");
  const custom = store.getState().exercises.at(-1)!;
  const folderId = s.addFolder("Upper / Lower");
  const dayId = s.addTemplateWorkout(folderId, "Upper A");
  s.addExerciseToTemplate(dayId, custom.id);
  const sessionId = s.startSessionFromTemplate(dayId);
  const entry = store.getState().sessions[0].exercises[0];
  s.updateSet(sessionId, entry.id, entry.sets[0].id, {
    weight: 225,
    reps: 5,
    done: true,
  });
  s.finishSession(sessionId);
  s.logBodyweight(80.5, "kg");
  s.setAccent("sky");
  s.setUnit("kg");
  return store;
}

describe("backup export and import", () => {
  const now = new Date(2026, 11, 23, 9, 5);

  it("round-trips a full snapshot into a fresh store", () => {
    const source = seededStore();
    const text = serializeBackup(selectPersistedState(source.getState()), now);

    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const target = createAppStore(createVersionedStorage(memoryStorage()));
    target.getState().replaceData(parsed.state);

    expect(selectPersistedState(target.getState())).toEqual(
      selectPersistedState(source.getState()),
    );
    expect(parsed.summary).toMatchObject({
      workouts: 1,
      inProgress: false,
      routineDays: 1,
      folders: 1,
      customExercises: 1,
      bodyweightEntries: 1,
    });
  });

  it("replaces existing local data instead of merging", () => {
    const text = serializeBackup(
      selectPersistedState(seededStore().getState()),
      now,
    );
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error("expected a valid backup");

    const target = createAppStore(createVersionedStorage(memoryStorage()));
    target.getState().addFolder("Local only");
    target.getState().replaceData(parsed.state);

    expect(target.getState().folders.map((f) => f.name)).toEqual(["Upper / Lower"]);
  });

  it("names the file after the local date and stamps the storage version", () => {
    expect(backupFileName(now)).toBe("logtracker-backup-2026-12-23.json");
    const file = JSON.parse(
      serializeBackup(selectPersistedState(seededStore().getState()), now),
    );
    expect(file.app).toBe("logtracker");
    expect(file.version).toBe(STORAGE_VERSION);
    expect(file.exportedAt).toBe(now.toISOString());
  });

  it("migrates a version 1 backup to UUID ids on import", () => {
    const text = JSON.stringify({
      app: "logtracker",
      version: 1,
      exportedAt: "2026-12-01T00:00:00.000Z",
      state: {
        folders: [{ id: "folder-old", name: "Legs", createdAt: 1 }],
        templateWorkouts: [
          { id: "day-old", name: "Legs A", folderId: "folder-old", createdAt: 2, exercises: [] },
        ],
      },
    });

    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error("expected a valid backup");

    expect(parsed.state.folders[0].id).not.toBe("folder-old");
    expect(parsed.state.templateWorkouts[0].folderId).toBe(parsed.state.folders[0].id);
    expect(parsed.summary.exportedAt).toBe("2026-12-01T00:00:00.000Z");
  });

  it.each([
    ["not json", "{oops", "not valid JSON"],
    ["another app's json", JSON.stringify({ hello: "world" }), "not a LogTracker backup"],
    [
      "a newer version",
      JSON.stringify({ app: "logtracker", version: STORAGE_VERSION + 1, state: {} }),
      "newer version",
    ],
    [
      "a missing version",
      JSON.stringify({ app: "logtracker", state: {} }),
      "no valid version",
    ],
    [
      "no state",
      JSON.stringify({ app: "logtracker", version: STORAGE_VERSION }),
      "no data",
    ],
  ])("rejects %s", (_label, text, message) => {
    const parsed = parseBackup(text);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.error).toContain(message);
  });

  it("keeps a workout when one set in the file is malformed", () => {
    const text = JSON.stringify({
      app: "logtracker",
      version: STORAGE_VERSION,
      state: {
        sessions: [
          {
            id: "11111111-1111-4111-8111-111111111111",
            startedAt: 1,
            endedAt: 2,
            exercises: [
              {
                id: "22222222-2222-4222-8222-222222222222",
                exerciseId: "guide:bench-press",
                sets: [
                  { id: "33333333-3333-4333-8333-333333333333", weight: 100, unit: "lb", reps: 5, done: true },
                  { id: "bad", weight: null },
                ],
              },
            ],
          },
        ],
      },
    });
    const parsed = parseBackup(text);
    if (!parsed.ok) throw new Error("expected a valid backup");
    expect(parsed.state.sessions[0].exercises[0].sets).toHaveLength(1);
  });
});

// Invariant: Replace data lifts the newer-version write guard, so the import is saved.
describe("import over data from a newer app version", () => {
  it("saves the imported snapshot and later changes", () => {
    const entries = new Map<string, string>();
    const adapter: KeyValueStorage = {
      getItem: (key) => entries.get(key) ?? null,
      setItem: (key, value) => {
        entries.set(key, value);
      },
      removeItem: (key) => {
        entries.delete(key);
      },
    };
    const newer = JSON.stringify({
      version: STORAGE_VERSION + 1,
      state: { unit: "kg" },
    });
    adapter.setItem("logtracker.state", newer);
    const saves = createDebouncedStorage(createVersionedStorage(adapter), 500);
    const target = createAppStore(saves);
    const parsed = parseBackup(
      serializeBackup(
        selectPersistedState(seededStore().getState()),
        new Date(2026, 11, 23),
      ),
    );
    if (!parsed.ok) throw new Error("expected a valid backup");

    target.getState().replaceData(parsed.state);
    target.getState().setAccent("amber");
    saves.flush();

    const saved = JSON.parse(entries.get("logtracker.state")!);
    expect(saved.version).toBe(STORAGE_VERSION);
    expect(saved.state.folders.map((f: { name: string }) => f.name)).toEqual([
      "Upper / Lower",
    ]);
    const device = JSON.parse(entries.get("logtracker.state.device")!);
    expect(device.state.accentId).toBe("amber");
  });
});
