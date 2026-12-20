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
    store.addSetToTemplate(workoutId, templateExerciseId, true);
    const sets = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].sets;
    expect(sets.map((s) => Boolean(s.warmup))).toEqual([false, true]);

    store.updateTemplateSet(workoutId, templateExerciseId, sets[0].id, {
      warmup: true,
    });
    const sessionId = store.startSessionFromTemplate(workoutId);
    const session = useAppStore
      .getState()
      .sessions.find((s) => s.id === sessionId)!;
    expect(session.exercises[0].sets.map((s) => Boolean(s.warmup))).toEqual([
      true,
      true,
    ]);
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
