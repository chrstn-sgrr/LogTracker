import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_WARMUP_SCHEME } from "./domain";
import { GUIDE_EXERCISES } from "./guide-exercises";
import {
  STORAGE_KEY,
  STORAGE_VERSION,
  createVersionedStorage,
  sanitizePersistedState,
} from "./persistence";
import type { KeyValueStorage } from "./persistence";
import { createSeedExercises } from "./seed";
import { createAppStore, useAppStore } from "./store";
import type { Exercise, Session } from "./types";

describe("preset workouts", () => {
  beforeEach(() => {
    useAppStore.setState({
      exercises: [],
      sessions: [],
      activeSessionId: null,
      unit: "lb",
      accentId: "lime",
      roundedCorners: false,
      warmupScheme: [
        { percent: 50, reps: "6-10" },
        { percent: 80, reps: "2-6" },
      ],
      bodyweightEntries: [],
      folders: [],
      templateWorkouts: [],
    });
  });

  it("builds a template and starts a session from it", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Bench Press", "chest");
    const exerciseId = useAppStore.getState().exercises[0].id;

    const folderId = store.addFolder("Push");
    const workoutId = store.addTemplateWorkout(folderId, "Day 1");
    store.addExerciseToTemplate(workoutId, exerciseId);
    const template = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!;
    const templateExerciseId = template.exercises[0].id;
    expect(template.exercises[0].sets).toHaveLength(1);
    expect(template.exercises[0].sets[0]).toMatchObject({
      weight: 0,
      unit: "lb",
    });
    const setId = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].sets[0].id;
    store.updateTemplateSet(workoutId, templateExerciseId, setId, {
      weight: 100,
      unit: "lb",
    });

    const sessionId = store.startSessionFromTemplate(workoutId);
    const session = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!;

    expect(session.exercises).toHaveLength(1);
    expect(session.exercises[0].sets).toHaveLength(1);
    expect(session.exercises[0].sets[0]).toMatchObject({
      weight: 100,
      unit: "lb",
      reps: 0,
      done: false,
    });
  });

  it("carries warmup sets from a template into a session", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Bench Press", "chest");
    const exerciseId = useAppStore.getState().exercises[0].id;

    const folderId = store.addFolder("Push");
    const workoutId = store.addTemplateWorkout(folderId, "Day 1");
    store.addExerciseToTemplate(workoutId, exerciseId);
    const templateExerciseId = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].id;
    store.addSetToTemplate(workoutId, templateExerciseId, "warmup");
    const sets = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].sets;
    expect(sets.map((s) => s.type)).toEqual(["working", "warmup"]);

    store.updateTemplateSet(workoutId, templateExerciseId, sets[0].id, {
      type: "warmup",
    });
    const sessionId = store.startSessionFromTemplate(workoutId);
    const session = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!;
    expect(session.exercises[0].sets.map((s) => s.type)).toEqual([
      "warmup",
      "warmup",
    ]);
  });

  it("generates and updates auto warmups from the heaviest working set", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Bench Press", "chest");
    const exerciseId = useAppStore.getState().exercises[0].id;
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, exerciseId);
    const sessionExerciseId = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!.exercises[0].id;
    const sessionExercise = () =>
      useAppStore
        .getState()
        .sessions.find((s) => s.id === sessionId)!.exercises[0];

    store.addSet(sessionId, sessionExerciseId, "working");
    const workingSetId = sessionExercise().sets[0].id;
    store.updateSessionExercise(sessionId, sessionExerciseId, {
      autoWarmups: true,
    });
    store.updateSet(sessionId, sessionExerciseId, workingSetId, {
      weight: 225,
      unit: "lb",
      reps: 5,
    });

    let sets = sessionExercise().sets;
    expect(sets.map((s) => s.type)).toEqual(["warmup", "warmup", "working"]);
    expect(sets.slice(0, 2)).toMatchObject([
      { weight: 115, unit: "lb", targetReps: "6-10" },
      { weight: 180, unit: "lb", targetReps: "2-6" },
    ]);

    store.addSet(sessionId, sessionExerciseId, "backoff");
    const backoffId = sessionExercise().sets.at(-1)!.id;
    store.updateSet(sessionId, sessionExerciseId, backoffId, {
      weight: 250,
      unit: "lb",
      reps: 5,
    });
    sets = sessionExercise().sets;
    expect(sets.slice(0, 2).map((s) => s.weight)).toEqual([125, 200]);

    store.updateSessionExercise(sessionId, sessionExerciseId, {
      autoWarmups: false,
    });
    expect(
      sessionExercise()
        .sets.filter((s) => s.type === "warmup")
        .every((s) => s.targetReps === undefined),
    ).toBe(true);
  });

  it("generates auto warmups when starting a template session", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Bench Press", "chest");
    const exerciseId = useAppStore.getState().exercises[0].id;
    const folderId = store.addFolder("Push");
    const workoutId = store.addTemplateWorkout(folderId, "Day 1");
    store.addExerciseToTemplate(workoutId, exerciseId);
    const templateExerciseId = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].id;
    const templateSetId = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].sets[0]
      .id;
    store.updateTemplateSet(workoutId, templateExerciseId, templateSetId, {
      weight: 225,
    });
    store.updateTemplateExercise(workoutId, templateExerciseId, {
      autoWarmups: true,
    });

    const sessionId = store.startSessionFromTemplate(workoutId);
    const session = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!;
    expect(session.exercises[0].autoWarmups).toBe(true);
    expect(session.exercises[0].sets).toMatchObject([
      { type: "warmup", weight: 115, unit: "lb", targetReps: "6-10" },
      { type: "warmup", weight: 180, unit: "lb", targetReps: "2-6" },
      { type: "working", weight: 225, unit: "lb" },
    ]);
  });

  it("stores readiness and joint pain flags", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Bench Press", "chest");
    const exerciseId = useAppStore.getState().exercises[0].id;
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, exerciseId);
    const sessionExerciseId = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!.exercises[0].id;
    store.addSet(sessionId, sessionExerciseId);
    const setId = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!.exercises[0].sets[0].id;

    store.updateSet(sessionId, sessionExerciseId, setId, { jointPain: true });
    store.setReadiness(sessionId, {
      sleep: "good",
      soreness: "none",
      soreMuscles: [],
      nutrition: "met",
      preWorkoutMeal: true,
      stress: "low",
    });

    const session = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!;
    expect(session.exercises[0].sets[0].jointPain).toBe(true);
    expect(session.readiness?.sleep).toBe("good");
  });

  it("snapshots brand, notes, and rep range from template into the session", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Pec Deck Machine", "chest", true);
    const exerciseId = useAppStore.getState().exercises[0].id;
    expect(useAppStore.getState().exercises[0].isMachine).toBe(true);

    const folderId = store.addFolder("Push");
    const workoutId = store.addTemplateWorkout(folderId, "Push");
    store.addExerciseToTemplate(workoutId, exerciseId);
    const templateExerciseId = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].id;
    store.updateTemplateExercise(workoutId, templateExerciseId, {
      machineBrand: "Life Fitness",
      notes: "Seat low",
      repMin: 8,
      repMax: 12,
      restSeconds: 180,
    });

    const sessionId = store.startSessionFromTemplate(workoutId);
    const session = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!;
    const sessionExercise = session.exercises[0];

    expect(sessionExercise).toMatchObject({
      machineBrand: "Life Fitness",
      notes: "Seat low",
      targetRepMin: 8,
      targetRepMax: 12,
      restSeconds: 180,
    });
    expect(sessionExercise.sets[0]).toMatchObject({ reps: 0, done: false });

    store.updateSessionExercise(sessionId, sessionExercise.id, {
      machineBrand: "Hammer Strength",
      notes: "Different gym today",
    });
    expect(
      useAppStore.getState().sessions.find((s) => s.id === sessionId)!
        .exercises[0],
    ).toMatchObject({
      machineBrand: "Hammer Strength",
      notes: "Different gym today",
    });
  });
});

describe("accent color", () => {
  it("defaults to lime and accepts known presets only", () => {
    const store = useAppStore.getState();
    expect(useAppStore.getState().accentId).toBe("lime");
    store.setAccent("violet");
    expect(useAppStore.getState().accentId).toBe("violet");
    store.setAccent("bogus");
    expect(useAppStore.getState().accentId).toBe("violet");
  });
});

describe("corners", () => {
  it("defaults to sharp and toggles", () => {
    expect(useAppStore.getState().roundedCorners).toBe(false);
    useAppStore.getState().setRoundedCorners(true);
    expect(useAppStore.getState().roundedCorners).toBe(true);
    useAppStore.getState().setRoundedCorners(false);
    expect(useAppStore.getState().roundedCorners).toBe(false);
  });
});

describe("bodyweight", () => {
  beforeEach(() => {
    useAppStore.setState({ bodyweightEntries: [], unit: "lb" });
  });

  it("keeps one entry per day, replaced by a later log the same day", () => {
    const store = useAppStore.getState();
    store.logBodyweight(80, "kg");
    store.logBodyweight(79.5, "kg");

    const entries = useAppStore.getState().bodyweightEntries;
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ weight: 79.5, unit: "kg" });
    expect(entries[0].date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("rejects non-positive weights", () => {
    const store = useAppStore.getState();
    store.logBodyweight(0, "lb");
    store.logBodyweight(-3, "lb");
    store.logBodyweight(Number.NaN, "lb");
    expect(useAppStore.getState().bodyweightEntries).toEqual([]);
  });
});

function memoryStorage(): KeyValueStorage & { snapshot: () => string | null } {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
    snapshot: () => entries.get(STORAGE_KEY) ?? null,
  };
}

describe("persistence", () => {
  it("restores sessions, routines, custom exercises, settings, and bodyweight after a reload without saving seeded exercises", () => {
    const storage = memoryStorage();
    const store = createAppStore(createVersionedStorage(storage));
    const actions = store.getState();

    actions.addCustomExercise("Garage Bench", "chest", false);
    const customExercise = store
      .getState()
      .exercises.find((exercise) => exercise.isCustom)!;
    expect(customExercise.name).toBe("Garage Bench");

    const folderId = actions.addFolder("Upper Body");
    const templateId = actions.addTemplateWorkout(folderId, "Push Day");
    actions.addExerciseToTemplate(templateId, customExercise.id);
    const templateExercise = store
      .getState()
      .templateWorkouts.find((workout) => workout.id === templateId)!
      .exercises[0];
    actions.updateTemplateExercise(templateId, templateExercise.id, {
      machineBrand: "Life Fitness",
      notes: "Seat 3",
      repMin: 6,
      repMax: 10,
      restSeconds: 120,
    });
    actions.updateTemplateSet(
      templateId,
      templateExercise.id,
      templateExercise.sets[0].id,
      { weight: 95, unit: "lb" },
    );

    const sessionId = actions.startSessionFromTemplate(templateId);
    const startedSession = store
      .getState()
      .sessions.find((session) => session.id === sessionId)!;
    const sessionExercise = startedSession.exercises[0];
    actions.updateSet(
      sessionId,
      sessionExercise.id,
      sessionExercise.sets[0].id,
      { reps: 8, done: true, jointPain: true },
    );
    actions.setReadiness(sessionId, {
      sleep: "good",
      soreness: "mild",
      soreMuscles: ["chest"],
      nutrition: "met",
      preWorkoutMeal: true,
      stress: "low",
    });
    actions.finishSession(sessionId);
    actions.startSession(1_700_000_000_000);
    const secondSessionId = store.getState().activeSessionId!;
    actions.finishSession(secondSessionId);
    const activeSessionId = actions.startSessionFromTemplate(templateId);

    actions.setUnit("kg");
    actions.setAccent("violet");
    actions.setRoundedCorners(true);
    actions.setWarmupScheme([
      { percent: 40, reps: "8-12" },
      { percent: 70, reps: "3-5" },
    ]);
    actions.logBodyweight(82.5, "kg");

    const raw = storage.snapshot();
    expect(raw).not.toBeNull();
    const saved = JSON.parse(raw!);
    expect(saved.version).toBe(STORAGE_VERSION);
    expect(saved.state.exercises).toHaveLength(1);
    expect(saved.state.exercises[0]).toMatchObject({
      id: customExercise.id,
      name: "Garage Bench",
      isCustom: true,
    });
    expect(raw).not.toContain('"guide:');

    const reloaded = createAppStore(createVersionedStorage(storage));
    const state = reloaded.getState();

    const seeds = state.exercises.filter((exercise) => !exercise.isCustom);
    expect(seeds).toHaveLength(GUIDE_EXERCISES.length);
    expect(seeds.map((exercise) => exercise.id)).toEqual(
      GUIDE_EXERCISES.map((exercise) => `guide:${exercise.slug}`),
    );
    expect(state.exercises.filter((exercise) => exercise.isCustom)).toEqual([
      expect.objectContaining({
        id: customExercise.id,
        name: "Garage Bench",
        muscleGroup: "chest",
        isCustom: true,
      }),
    ]);

    expect(state.sessions).toHaveLength(3);
    const restoredSession = state.sessions.find(
      (session) => session.id === sessionId,
    )!;
    expect(restoredSession).toMatchObject({
      id: sessionId,
      endedAt: expect.any(Number),
      exercises: [
        {
          exerciseId: customExercise.id,
          machineBrand: "Life Fitness",
          notes: "Seat 3",
          targetRepMin: 6,
          targetRepMax: 10,
          restSeconds: 120,
          sets: [
            {
              weight: 95,
              unit: "lb",
              reps: 8,
              done: true,
              jointPain: true,
            },
          ],
        },
      ],
    });
    expect(restoredSession.readiness).toMatchObject({
      sleep: "good",
      soreness: "mild",
      soreMuscles: ["chest"],
    });
    expect(
      state.sessions.find((session) => session.id === secondSessionId)?.endedAt,
    ).toEqual(expect.any(Number));
    expect(state.activeSessionId).toBe(activeSessionId);

    expect(state.folders).toEqual([
      {
        id: folderId,
        name: "Upper Body",
        createdAt: expect.any(Number),
        updatedAt: expect.any(Number),
      },
    ]);
    expect(state.templateWorkouts).toHaveLength(1);
    expect(state.templateWorkouts[0]).toMatchObject({
      id: templateId,
      name: "Push Day",
      folderId,
    });
    expect(state.templateWorkouts[0].exercises[0]).toMatchObject({
      exerciseId: customExercise.id,
      machineBrand: "Life Fitness",
      notes: "Seat 3",
      repMin: 6,
      repMax: 10,
      restSeconds: 120,
    });

    expect(state.unit).toBe("kg");
    expect(state.accentId).toBe("violet");
    expect(state.roundedCorners).toBe(true);
    expect(state.warmupScheme).toEqual([
      { percent: 40, reps: "8-12" },
      { percent: 70, reps: "3-5" },
    ]);
    expect(state.bodyweightEntries).toHaveLength(1);
    expect(state.bodyweightEntries[0]).toMatchObject({
      weight: 82.5,
      unit: "kg",
    });
  });

  it("migrates a version 0 snapshot that included seeded exercises and rewrites it as the current version", () => {
    const storage = memoryStorage();
    const legacyCustomExercise: Exercise = {
      id: "0a1b2c3d-0001-4000-8000-000000000001",
      name: "Trap Bar Deadlift",
      muscleGroup: "legs",
      isCustom: true,
      isMachine: false,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_000_000,
    };
    const legacySession: Session = {
      id: "0a1b2c3d-0002-4000-8000-000000000002",
      startedAt: 1_700_000_100_000,
      endedAt: 1_700_000_200_000,
      updatedAt: 1_700_000_200_000,
      exercises: [
        {
          id: "0a1b2c3d-0003-4000-8000-000000000003",
          position: 0,
          exerciseId: legacyCustomExercise.id,
          sets: [
            {
              id: "0a1b2c3d-0004-4000-8000-000000000004",
              weight: 225,
              unit: "lb",
              reps: 5,
              done: true,
              type: "working",
            },
          ],
        },
      ],
    };
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 0,
        state: {
          exercises: [...createSeedExercises(), legacyCustomExercise],
          sessions: [legacySession],
          activeSessionId: null,
          unit: "kg",
          accentId: "amber",
          roundedCorners: true,
          warmupScheme: [{ percent: 50, reps: "6-10" }],
          bodyweightEntries: [
            { id: "0a1b2c3d-0005-4000-8000-000000000005", date: "2026-12-20", weight: 80, unit: "kg" },
          ],
          folders: [{ id: "0a1b2c3d-0006-4000-8000-000000000006", name: "Legs", createdAt: 1 }],
          templateWorkouts: [],
        },
      }),
    );

    const store = createAppStore(createVersionedStorage(storage));
    const state = store.getState();

    expect(state.exercises).toHaveLength(GUIDE_EXERCISES.length + 1);
    expect(state.exercises.at(-1)).toMatchObject({
      id: legacyCustomExercise.id,
      name: "Trap Bar Deadlift",
      isCustom: true,
    });
    expect(state.sessions).toEqual([legacySession]);
    expect(state.unit).toBe("kg");
    expect(state.accentId).toBe("amber");
    expect(state.roundedCorners).toBe(true);
    expect(state.warmupScheme).toEqual([{ percent: 50, reps: "6-10" }]);
    expect(state.bodyweightEntries).toEqual([
      {
        id: "0a1b2c3d-0005-4000-8000-000000000005",
        date: "2026-12-20",
        weight: 80,
        unit: "kg",
        updatedAt: Date.parse("2026-12-20"),
      },
    ]);
    expect(state.folders).toEqual([
      { id: "0a1b2c3d-0006-4000-8000-000000000006", name: "Legs", createdAt: 1, updatedAt: 1 },
    ]);

    const rewritten = JSON.parse(storage.snapshot()!);
    expect(rewritten.version).toBe(STORAGE_VERSION);
    expect(rewritten.state.exercises).toHaveLength(1);
    expect(rewritten.state.exercises[0].id).toBe(legacyCustomExercise.id);
    expect(storage.snapshot()).not.toContain('"guide:');
  });

  it("treats an unversioned snapshot as version 0 and migrates it", () => {
    const storage = memoryStorage();
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ state: { unit: "kg", accentId: "sky" } }),
    );

    const store = createAppStore(createVersionedStorage(storage));

    expect(store.getState().unit).toBe("kg");
    expect(store.getState().accentId).toBe("sky");
    expect(store.getState().exercises).toHaveLength(GUIDE_EXERCISES.length);
    expect(JSON.parse(storage.snapshot()!).version).toBe(STORAGE_VERSION);
  });

  it("clears corrupt saved data and starts from defaults", () => {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, "{not valid json");

    const store = createAppStore(createVersionedStorage(storage));
    const state = store.getState();

    expect(state.sessions).toEqual([]);
    expect(state.exercises).toHaveLength(GUIDE_EXERCISES.length);
    expect(state.unit).toBe("lb");
    expect(storage.snapshot()).toBeNull();
  });

  it("keeps valid saved records and resets only malformed fields", () => {
    const storage = memoryStorage();
    const validSession: Session = {
      id: "valid-session",
      startedAt: 1_700_000_000_000,
      endedAt: null,
      updatedAt: 1_700_000_000_000,
      exercises: [
        {
          id: "valid-entry",
          position: 0,
          exerciseId: "legacy-custom-exercise",
          sets: [
            {
              id: "valid-set",
              weight: 100,
              unit: "lb",
              reps: 5,
              done: true,
            },
          ],
        },
      ],
    };
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 2,
        state: {
          exercises: [
            {
              id: "guide:bench-press",
              name: "Bench Press",
              muscleGroup: "chest",
              isCustom: false,
              createdAt: 1,
            },
          ],
          sessions: [validSession],
          activeSessionId: "missing-session",
          unit: "stone",
          accentId: "bogus",
          roundedCorners: "yes",
          warmupScheme: "bad",
          bodyweightEntries: [{ id: "bad-entry" }],
          folders: [],
          templateWorkouts: "bad",
        },
      }),
    );

    const store = createAppStore(createVersionedStorage(storage));
    const state = store.getState();

    expect(state.sessions).toEqual([validSession]);
    expect(state.activeSessionId).toBeNull();
    expect(state.exercises).toHaveLength(GUIDE_EXERCISES.length);
    expect(state.unit).toBe("lb");
    expect(state.accentId).toBe("lime");
    expect(state.roundedCorners).toBe(false);
    expect(state.warmupScheme).toEqual(DEFAULT_WARMUP_SCHEME);
    expect(state.bodyweightEntries).toEqual([]);
    expect(state.templateWorkouts).toEqual([]);
  });

  it("ignores data written by a newer schema version without overwriting it", () => {
    const storage = memoryStorage();
    const newerPayload = JSON.stringify({
      version: STORAGE_VERSION + 1,
      state: { unit: "kg" },
    });
    storage.setItem(STORAGE_KEY, newerPayload);

    const store = createAppStore(createVersionedStorage(storage));

    expect(store.getState().unit).toBe("lb");
    store.getState().setUnit("kg");
    expect(storage.snapshot()).toBe(newerPayload);
  });
});

describe("routine day and live workout fixes", () => {
  beforeEach(() => {
    useAppStore.setState({
      exercises: [],
      sessions: [],
      activeSessionId: null,
      unit: "lb",
      warmupScheme: [
        { percent: 50, reps: "6-10" },
        { percent: 80, reps: "2-6" },
      ],
      folders: [],
      templateWorkouts: [],
    });
  });

  it("remembers the routine day a workout started from", () => {
    const store = useAppStore.getState();
    const folderId = store.addFolder("Upper / Lower");
    const upper = store.addTemplateWorkout(folderId, "Upper A");
    const lower = store.addTemplateWorkout(folderId, "Lower A");
    const sessionId = store.startSessionFromTemplate(lower);
    const session = useAppStore.getState().sessions.find((s) => s.id === sessionId)!;
    expect(session.templateId).toBe(lower);
    expect(session.templateId).not.toBe(upper);
    useAppStore.getState().discardSession(sessionId);
    const blank = useAppStore.getState().startSession();
    expect(
      useAppStore.getState().sessions.find((s) => s.id === blank)!.templateId,
    ).toBeUndefined();
  });

  it("changes rest time and rep target for the open workout only", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Bench Press", "chest");
    const exerciseId = useAppStore.getState().exercises[0].id;
    const folderId = store.addFolder("Push");
    const dayId = store.addTemplateWorkout(folderId, "Day 1");
    store.addExerciseToTemplate(dayId, exerciseId);
    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const entryId = useAppStore.getState().sessions[0].exercises[0].id;

    useAppStore.getState().updateSessionExercise(sessionId, entryId, {
      restSeconds: 150,
      targetRepMin: 6,
      targetRepMax: 8,
    });

    const entry = useAppStore.getState().sessions[0].exercises[0];
    expect(entry).toMatchObject({ restSeconds: 150, targetRepMin: 6, targetRepMax: 8 });
    const day = useAppStore.getState().templateWorkouts[0].exercises[0];
    expect(day.restSeconds).toBeUndefined();
    expect(day.repMin).toBeUndefined();
  });

  it("refreshes auto warmups in the open workout when the scheme changes", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Squat", "legs");
    const exerciseId = useAppStore.getState().exercises[0].id;
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, exerciseId);
    const entryId = useAppStore.getState().sessions[0].exercises[0].id;
    store.addSet(sessionId, entryId, "working");
    const setId = useAppStore.getState().sessions[0].exercises[0].sets[0].id;
    store.updateSessionExercise(sessionId, entryId, { autoWarmups: true });
    store.updateSet(sessionId, entryId, setId, { weight: 200, unit: "lb", reps: 5 });
    expect(
      useAppStore.getState().sessions[0].exercises[0].sets.map((s) => s.weight),
    ).toEqual([100, 160, 200]);

    useAppStore.getState().setWarmupScheme([{ percent: 60, reps: "5" }]);

    const sets = useAppStore.getState().sessions[0].exercises[0].sets;
    expect(sets.map((s) => [s.type, s.weight, s.targetReps])).toEqual([
      ["warmup", 120, "5"],
      ["working", 200, undefined],
    ]);
  });

  it("leaves finished workouts alone when the scheme changes", () => {
    const store = useAppStore.getState();
    store.addCustomExercise("Squat", "legs");
    const exerciseId = useAppStore.getState().exercises[0].id;
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, exerciseId);
    const entryId = useAppStore.getState().sessions[0].exercises[0].id;
    store.addSet(sessionId, entryId, "working");
    const setId = useAppStore.getState().sessions[0].exercises[0].sets[0].id;
    store.updateSessionExercise(sessionId, entryId, { autoWarmups: true });
    store.updateSet(sessionId, entryId, setId, { weight: 200, unit: "lb", reps: 5 });
    useAppStore.getState().finishSession(sessionId);

    useAppStore.getState().setWarmupScheme([{ percent: 60, reps: "5" }]);

    expect(
      useAppStore.getState().sessions[0].exercises[0].sets.map((s) => s.weight),
    ).toEqual([100, 160, 200]);
  });
});

describe("guide exercises", () => {
  it("files the guide's Back exercises under back, not core", () => {
    const byName = (name: string) => GUIDE_EXERCISES.find((e) => e.name === name);
    for (const name of ["Barbell Row", "Seated Cable Row", "T-Bar Row", "Rack Pull"]) {
      expect(byName(name)?.muscleGroup).toBe("back");
    }
    const strayBack = GUIDE_EXERCISES.filter(
      (e) => e.primaryMuscle === "Back" && e.muscleGroup !== "back",
    );
    expect(strayBack).toEqual([]);
  });
});

describe("custom exercises", () => {
  // LOGT polish "custom-edit": rename, regroup and delete from the exercise page.
  beforeEach(() => {
    useAppStore.setState({
      exercises: createSeedExercises(),
      sessions: [],
      activeSessionId: null,
      folders: [],
      templateWorkouts: [],
    });
  });

  const addCustom = (name: string) => {
    useAppStore.getState().addCustomExercise(name, "back");
    return useAppStore.getState().exercises.find((e) => e.name === name)!;
  };

  it("renames and regroups a custom exercise", () => {
    const custom = addCustom("Smith RDL");
    useAppStore
      .getState()
      .updateCustomExercise(custom.id, { name: "  Smith Machine RDL ", muscleGroup: "legs" });
    const updated = useAppStore.getState().exercises.find((e) => e.id === custom.id)!;
    expect(updated).toMatchObject({ name: "Smith Machine RDL", muscleGroup: "legs", isCustom: true });
  });

  it("ignores a blank name and leaves built-in exercises alone", () => {
    const custom = addCustom("Cable Y Raise");
    const builtIn = useAppStore.getState().exercises.find((e) => !e.isCustom)!;
    const store = useAppStore.getState();
    store.updateCustomExercise(custom.id, { name: "   " });
    store.updateCustomExercise(builtIn.id, { name: "Renamed", muscleGroup: "arms" });
    store.deleteCustomExercise(builtIn.id);
    const state = useAppStore.getState();
    expect(state.exercises.find((e) => e.id === custom.id)!.name).toBe("Cable Y Raise");
    expect(state.exercises.find((e) => e.id === builtIn.id)).toEqual(builtIn);
  });

  it("keeps the name in history and drops the exercise from routine days on delete", () => {
    const custom = addCustom("Landmine Row");
    const store = useAppStore.getState();
    const folderId = store.addFolder("Pull");
    const dayId = store.addTemplateWorkout(folderId, "Pull A");
    store.addExerciseToTemplate(dayId, custom.id);
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, custom.id);
    store.finishSession(sessionId);

    useAppStore.getState().deleteCustomExercise(custom.id);

    const state = useAppStore.getState();
    expect(state.exercises.some((e) => e.id === custom.id)).toBe(false);
    expect(state.templateWorkouts[0].exercises).toEqual([]);
    expect(state.sessions[0].exercises).toHaveLength(1);
    expect(state.sessions[0].exercises[0]).toMatchObject({
      exerciseId: custom.id,
      exerciseName: "Landmine Row",
    });
  });

  it("keeps a saved exercise name through a reload", () => {
    const storage = memoryStorage();
    const first = createAppStore(createVersionedStorage(storage));
    first.getState().addCustomExercise("Landmine Row", "back");
    const id = first.getState().exercises.find((e) => e.isCustom)!.id;
    const sessionId = first.getState().startSession();
    first.getState().addExerciseToSession(sessionId, id);
    first.getState().finishSession(sessionId);
    first.getState().deleteCustomExercise(id);

    const reloaded = createAppStore(createVersionedStorage(storage));
    expect(reloaded.getState().sessions[0].exercises[0].exerciseName).toBe("Landmine Row");
  });
});

describe("routine days", () => {
  // LOGT polish "routine-page": reorder and duplicate days, remember the source day.
  beforeEach(() => {
    useAppStore.setState({
      sessions: [],
      activeSessionId: null,
      folders: [],
      templateWorkouts: [],
    });
  });

  const setup = () => {
    const store = useAppStore.getState();
    const folderId = store.addFolder("Split");
    const otherFolder = store.addFolder("Other");
    const a = store.addTemplateWorkout(folderId, "A");
    const other = store.addTemplateWorkout(otherFolder, "Other day");
    const b = store.addTemplateWorkout(folderId, "B");
    const c = store.addTemplateWorkout(folderId, "C");
    return { folderId, a, b, c, other };
  };
  const names = (folderId: string) =>
    useAppStore
      .getState()
      .templateWorkouts.filter((w) => w.folderId === folderId)
      .map((w) => w.name);

  it("moves a day among its own routine's days, not past other routines' days", () => {
    const { folderId, a, b, c, other } = setup();
    useAppStore.getState().moveTemplateWorkout(b, -1);
    expect(names(folderId)).toEqual(["B", "A", "C"]);
    useAppStore.getState().moveTemplateWorkout(a, 1);
    expect(names(folderId)).toEqual(["B", "C", "A"]);
    useAppStore.getState().moveTemplateWorkout(b, -1);
    useAppStore.getState().moveTemplateWorkout(a, 1);
    expect(names(folderId)).toEqual(["B", "C", "A"]);
    expect(
      useAppStore.getState().templateWorkouts.find((w) => w.id === other)!.name,
    ).toBe("Other day");
    expect(c).toBeTruthy();
  });

  it("duplicates a day with fresh ids right after the original", () => {
    const { folderId, a } = setup();
    const store = useAppStore.getState();
    store.addExerciseToTemplate(a, "ex-1");
    const copyId = useAppStore.getState().duplicateTemplateWorkout(a)!;
    const days = useAppStore.getState().templateWorkouts;
    const original = days.find((w) => w.id === a)!;
    const copy = days.find((w) => w.id === copyId)!;
    expect(names(folderId)).toEqual(["A", "A copy", "B", "C"]);
    expect(copy.exercises).toHaveLength(1);
    expect(copy.exercises[0].exerciseId).toBe("ex-1");
    expect(copy.exercises[0].id).not.toBe(original.exercises[0].id);
    expect(copy.exercises[0].sets[0].id).not.toBe(original.exercises[0].sets[0].id);
    expect(useAppStore.getState().duplicateTemplateWorkout("missing")).toBeNull();
  });

  it("links a workout to the day it started from", () => {
    const { a } = setup();
    const sessionId = useAppStore.getState().startSessionFromTemplate(a);
    expect(
      useAppStore.getState().sessions.find((s) => s.id === sessionId)!.templateId,
    ).toBe(a);
  });
});

describe("workout order and day name", () => {
  beforeEach(() => {
    useAppStore.setState({
      exercises: [],
      sessions: [],
      activeSessionId: null,
      folders: [],
      templateWorkouts: [],
    });
  });

  it("moves exercises up and down inside a workout", () => {
    const store = useAppStore.getState();
    const sessionId = store.startSession();
    store.addExercisesToSession(sessionId, ["a", "b", "c"]);
    const ids = () =>
      useAppStore.getState().sessions[0].exercises.map((e) => e.exerciseId);
    const entryId = (exerciseId: string) =>
      useAppStore.getState().sessions[0].exercises.find((e) => e.exerciseId === exerciseId)!.id;
    expect(ids()).toEqual(["a", "b", "c"]);
    store.moveExerciseInSession(sessionId, entryId("c"), -1);
    expect(ids()).toEqual(["a", "c", "b"]);
    store.moveExerciseInSession(sessionId, entryId("a"), -1);
    expect(ids()).toEqual(["a", "c", "b"]);
    store.moveExerciseInSession(sessionId, entryId("a"), 1);
    expect(ids()).toEqual(["c", "a", "b"]);
  });

  it("moves exercises inside a routine day and a started workout keeps that order and the day name", () => {
    const store = useAppStore.getState();
    const folderId = store.addFolder("Split");
    const dayId = store.addTemplateWorkout(folderId, "Upper A");
    store.addExercisesToTemplate(dayId, ["a", "b"]);
    const day = () => useAppStore.getState().templateWorkouts[0];
    store.moveExerciseInTemplate(dayId, day().exercises[1].id, -1);
    expect(day().exercises.map((e) => e.exerciseId)).toEqual(["b", "a"]);

    const sessionId = store.startSessionFromTemplate(dayId);
    store.renameTemplateWorkout(dayId, "Renamed");
    const started = useAppStore.getState().sessions.find((s) => s.id === sessionId)!;
    expect(started.exercises.map((e) => e.exerciseId)).toEqual(["b", "a"]);
    expect(started.dayName).toBe("Upper A");
  });

  it("adds several exercises to a workout in one step", () => {
    const store = useAppStore.getState();
    const sessionId = store.startSession();
    store.addExercisesToSession(sessionId, ["a", "b"]);
    expect(useAppStore.getState().sessions[0].exercises).toHaveLength(2);
  });
});

describe("rest timer", () => {
  // Rest bar item of the LogTracker polish plan: the end time lives in the store and is saved.
  const NOW = 1_700_000_000_000;

  it("starts, adjusts by 10 seconds and clears the rest end", () => {
    const store = createAppStore(createVersionedStorage(memoryStorage()));
    store.getState().startRest(90, NOW);
    expect(store.getState().restEndsAt).toBe(NOW + 90_000);

    store.getState().adjustRest(10, NOW + 1_000);
    expect(store.getState().restEndsAt).toBe(NOW + 100_000);
    store.getState().adjustRest(-10, NOW + 1_000);
    store.getState().adjustRest(-10, NOW + 1_000);
    expect(store.getState().restEndsAt).toBe(NOW + 80_000);

    store.getState().clearRest();
    expect(store.getState().restEndsAt).toBeNull();
  });

  it("replaces a running rest when a new set starts one", () => {
    const store = createAppStore(createVersionedStorage(memoryStorage()));
    store.getState().startRest(90, NOW);
    store.getState().startRest(60, NOW + 5_000);
    expect(store.getState().restEndsAt).toBe(NOW + 65_000);
  });

  it("ends the rest when -10 would pass zero and ignores adjusting with no rest", () => {
    const store = createAppStore(createVersionedStorage(memoryStorage()));
    store.getState().adjustRest(10, NOW);
    expect(store.getState().restEndsAt).toBeNull();
    store.getState().startRest(8, NOW);
    store.getState().adjustRest(-10, NOW);
    expect(store.getState().restEndsAt).toBeNull();
  });

  it("keeps the saved end time through a reload while a workout is open", () => {
    const storage = memoryStorage();
    const first = createAppStore(createVersionedStorage(storage));
    first.getState().startSession();
    first.getState().startRest(90, NOW);

    const reloaded = createAppStore(createVersionedStorage(storage));
    expect(reloaded.getState().restEndsAt).toBe(NOW + 90_000);
  });

  it("drops the rest when the workout is finished or discarded", () => {
    const store = createAppStore(createVersionedStorage(memoryStorage()));
    const first = store.getState().startSession();
    store.getState().startRest(90, NOW);
    store.getState().finishSession(first);
    expect(store.getState().restEndsAt).toBeNull();

    const second = store.getState().startSession();
    store.getState().startRest(90, NOW);
    store.getState().discardSession(second);
    expect(store.getState().restEndsAt).toBeNull();
  });

  it("ignores a saved end time with no workout open", () => {
    const state = sanitizePersistedState({
      activeSessionId: null,
      restEndsAt: NOW,
    });
    expect(state.restEndsAt).toBeNull();
  });
});

describe("editing finished workouts", () => {
  // Source: the captain's answer "editable": weights, reps, set types and
  // notes can be fixed on a finished workout, and it can be deleted.
  function finishedWorkout() {
    const store = useAppStore.getState();
    const sessionId = store.startSession();
    store.addExercisesToSession(sessionId, ["bench"]);
    const entry = () => useAppStore.getState().sessions[0].exercises[0];
    store.updateSessionExercise(sessionId, entry().id, { autoWarmups: true });
    store.addSet(sessionId, entry().id, "working");
    const setId = entry().sets.find((s) => s.type !== "warmup")!.id;
    store.updateSet(sessionId, entry().id, setId, {
      weight: 185,
      reps: 5,
      done: true,
    });
    return { sessionId, entry, setId };
  }

  beforeEach(() => {
    useAppStore.setState({
      sessions: [],
      activeSessionId: null,
      unit: "lb",
      warmupScheme: [
        { percent: 50, reps: "6-10" },
        { percent: 80, reps: "2-6" },
      ],
    });
  });

  it("fixes weight, reps and type of a finished set without regenerating warmups", () => {
    const { sessionId, entry, setId } = finishedWorkout();
    const store = useAppStore.getState();
    store.finishSession(sessionId);
    const warmupsBefore = entry().sets.filter((s) => s.type === "warmup");
    expect(warmupsBefore).toHaveLength(2);

    store.editFinishedSet(sessionId, entry().id, setId, {
      weight: 195,
      reps: 6,
      type: "failure",
    });
    const sets = entry().sets;
    expect(sets.find((s) => s.id === setId)).toMatchObject({
      weight: 195,
      reps: 6,
      type: "failure",
      done: true,
    });
    expect(sets.filter((s) => s.type === "warmup")).toEqual(warmupsBefore);
  });

  it("edits notes of a finished workout", () => {
    const { sessionId, entry } = finishedWorkout();
    const store = useAppStore.getState();
    store.finishSession(sessionId);
    store.updateSessionExercise(sessionId, entry().id, { notes: "Paused reps" });
    expect(entry().notes).toBe("Paused reps");
  });

  it("does not edit the sets of a workout still open", () => {
    const { sessionId, entry, setId } = finishedWorkout();
    useAppStore.getState().editFinishedSet(sessionId, entry().id, setId, {
      weight: 999,
    });
    expect(entry().sets.find((s) => s.id === setId)!.weight).toBe(185);
  });

  it("deletes a finished workout and leaves an open one alone", () => {
    const { sessionId } = finishedWorkout();
    const store = useAppStore.getState();
    store.deleteFinishedSession(sessionId);
    expect(useAppStore.getState().sessions).toHaveLength(1);
    store.finishSession(sessionId);
    store.deleteFinishedSession(sessionId);
    expect(useAppStore.getState().sessions).toHaveLength(0);
  });
});
