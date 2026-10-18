import { beforeEach, describe, expect, it } from "vitest";
import { useAppStore } from "./store";

describe("preset workouts", () => {
  beforeEach(() => {
    useAppStore.setState({
      exercises: [],
      sessions: [],
      activeSessionId: null,
      unit: "lb",
      restDurationSeconds: 90,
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
    store.addSetToTemplate(workoutId, templateExerciseId);
    const setId = useAppStore
      .getState()
      .templateWorkouts.find((w) => w.id === workoutId)!.exercises[0].sets[0].id;
    store.updateTemplateSet(workoutId, templateExerciseId, setId, {
      weight: 100,
      unit: "lb",
      reps: 5,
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
      reps: 5,
      done: false,
    });
  });
});
