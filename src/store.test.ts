import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "./store";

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
