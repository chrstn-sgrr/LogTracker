/// <reference types="node" />
// Intent: LOGT-25 additions - swap for today, notes that follow an exercise, bodyweight
// custom exercises, starter routines, pose pictures and the guide's 38 new exercises,
// saved in the version 3 layout with updatedAt and deletedAt.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { GUIDE_EXERCISES } from "./guide-exercises";
import {
  STORAGE_KEY,
  createDebouncedStorage,
  createVersionedStorage,
  sanitizePersistedState,
  sessionsKey,
} from "./persistence";
import type { KeyValueStorage } from "./persistence";
import { createSeedExercises } from "./seed";
import { STARTER_ROUTINES } from "./starter-routines";
import { createAppStore, useAppStore } from "./store";
import before from "./test-fixtures/guide-exercises-before.json";

const BENCH = "guide:bench-press";
const SQUAT = "guide:squat";
const PLANK = "guide:plank";
const RUNNING = "guide:running";
const ASSISTED = "guide:assisted-pull-up";

function reset() {
  useAppStore.setState({
    exercises: createSeedExercises(),
    sessions: [],
    activeSessionId: null,
    restEndsAt: null,
    unit: "lb",
    folders: [],
    templateWorkouts: [],
    exerciseNotes: [],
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

describe("the guide import", () => {
  it("adds the 38 duration, distance and assisted exercises", () => {
    const byType = (type: string) => GUIDE_EXERCISES.filter((e) => e.exerciseType === type);
    expect(byType("duration")).toHaveLength(25);
    expect(byType("distance_duration")).toHaveLength(10);
    expect(byType("assisted_bodyweight")).toHaveLength(3);
    expect(GUIDE_EXERCISES).toHaveLength(250 + 38);
  });

  it("keeps every existing exercise id, name, group and type", () => {
    const seeded = new Map(createSeedExercises().map((e) => [e.id, e]));
    for (const old of before) {
      expect(seeded.get(`guide:${old.slug}`), old.slug).toMatchObject({
        name: old.name,
        muscleGroup: old.muscleGroup,
        exerciseType: old.exerciseType,
      });
    }
  });

  it("gives every guide exercise one 512 px pose picture", () => {
    for (const entry of GUIDE_EXERCISES) {
      const path = join(__dirname, "..", "assets", "poses", `${entry.slug}.png`);
      expect(existsSync(path), entry.slug).toBe(true);
      const png = readFileSync(path);
      expect(png.subarray(1, 4).toString(), entry.slug).toBe("PNG");
      expect([png.readUInt32BE(16), png.readUInt32BE(20)], entry.slug).toEqual([512, 512]);
    }
  });
});

describe("custom bodyweight exercises", () => {
  beforeEach(reset);

  it("saves the type chosen when the exercise is added", () => {
    useAppStore.getState().addCustomExercise("Ring Row", "back", false, "bodyweight_reps");
    useAppStore.getState().addCustomExercise("Cable Row", "back", true);
    const [ring, cable] = useAppStore.getState().exercises.filter((e) => e.isCustom);
    expect(ring.exerciseType).toBe("bodyweight_reps");
    expect(cable.exerciseType).toBeUndefined();
  });

  it("switches a custom exercise to bodyweight and back, leaving built-in ones alone", () => {
    useAppStore.getState().addCustomExercise("Ring Row", "back");
    const id = useAppStore.getState().exercises.find((e) => e.isCustom)!.id;
    useAppStore.getState().updateCustomExercise(id, { exerciseType: "bodyweight_reps" });
    expect(useAppStore.getState().exercises.find((e) => e.id === id)!.exerciseType).toBe(
      "bodyweight_reps",
    );
    useAppStore.getState().updateCustomExercise(id, { exerciseType: "weight_reps" });
    expect(useAppStore.getState().exercises.find((e) => e.id === id)!.exerciseType).toBeUndefined();
    useAppStore.getState().updateCustomExercise(BENCH, { exerciseType: "duration" });
    expect(useAppStore.getState().exercises.find((e) => e.id === BENCH)!.exerciseType).toBe(
      "weight_reps",
    );
  });
});

describe("swapping an exercise for today", () => {
  beforeEach(reset);

  function plannedDay() {
    const s = useAppStore.getState();
    const folderId = s.addFolder("Push");
    const dayId = s.addTemplateWorkout(folderId, "Push");
    s.addExerciseToTemplate(dayId, BENCH);
    const entryId = useAppStore.getState().templateWorkouts[0].exercises[0].id;
    s.addSetToTemplate(dayId, entryId);
    s.updateTemplateExercise(dayId, entryId, { repMin: 6, repMax: 8 });
    return { dayId, entryId };
  }

  it("replaces the exercise in the open workout and leaves the routine day as planned", () => {
    const { dayId } = plannedDay();
    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const entry = () => useAppStore.getState().sessions[0].exercises[0];
    expect(entry().sets).toHaveLength(2);

    useAppStore.getState().swapSessionExercise(sessionId, entry().id, "guide:incline-dumbbell-press");

    expect(entry()).toMatchObject({
      exerciseId: "guide:incline-dumbbell-press",
      swappedFromExerciseId: BENCH,
      targetRepMin: 6,
      targetRepMax: 8,
    });
    expect(entry().sets).toHaveLength(2);
    expect(entry().sets.every((x) => !x.done && x.reps === 0)).toBe(true);
    expect(useAppStore.getState().templateWorkouts[0].exercises[0].exerciseId).toBe(BENCH);
  });

  it("starts the new exercise from its own last time", () => {
    const { dayId } = plannedDay();
    // Last time on the replacement: 60 lb.
    const s = useAppStore.getState();
    const past = s.startSession(1_000);
    s.addExerciseToSession(past, "guide:incline-dumbbell-press");
    const pastEntry = useAppStore.getState().sessions[0].exercises[0];
    s.addSet(past, pastEntry.id);
    const setId = useAppStore.getState().sessions[0].exercises[0].sets[0].id;
    s.updateSet(past, pastEntry.id, setId, { weight: 60, reps: 10, done: true });
    s.finishSession(past);

    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const entry = () => useAppStore.getState().sessions[0].exercises[0];
    useAppStore.getState().swapSessionExercise(sessionId, entry().id, "guide:incline-dumbbell-press");
    expect(entry().sets.map((x) => x.weight)).toEqual([60, 0]);
  });

  it("swapping back to the planned exercise clears the mark", () => {
    const { dayId } = plannedDay();
    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const entry = () => useAppStore.getState().sessions[0].exercises[0];
    useAppStore.getState().swapSessionExercise(sessionId, entry().id, SQUAT);
    useAppStore.getState().swapSessionExercise(sessionId, entry().id, BENCH);
    expect(entry().exerciseId).toBe(BENCH);
    expect(entry().swappedFromExerciseId).toBeUndefined();
  });

  it("keeps the original when swapped twice", () => {
    const { dayId } = plannedDay();
    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const entry = () => useAppStore.getState().sessions[0].exercises[0];
    useAppStore.getState().swapSessionExercise(sessionId, entry().id, SQUAT);
    useAppStore.getState().swapSessionExercise(sessionId, entry().id, "guide:leg-press");
    expect(entry().swappedFromExerciseId).toBe(BENCH);
  });

  it("swaps to a timed exercise: sets lose rep targets and warmups", () => {
    const { dayId, entryId } = plannedDay();
    useAppStore.getState().updateTemplateExercise(dayId, entryId, { autoWarmups: true });
    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const entry = () => useAppStore.getState().sessions[0].exercises[0];
    expect(entry().sets.some((x) => x.type === "warmup")).toBe(false);
    useAppStore.getState().swapSessionExercise(sessionId, entry().id, PLANK);
    expect(entry()).toMatchObject({ exerciseId: PLANK, autoWarmups: false });
    expect(entry().targetRepMin).toBeUndefined();
    expect(entry().sets).toHaveLength(2);
  });

  it("does nothing for a finished workout or an unknown exercise", () => {
    const { dayId } = plannedDay();
    const sessionId = useAppStore.getState().startSessionFromTemplate(dayId);
    const id = useAppStore.getState().sessions[0].exercises[0].id;
    useAppStore.getState().swapSessionExercise(sessionId, id, "guide:nope");
    expect(useAppStore.getState().sessions[0].exercises[0].exerciseId).toBe(BENCH);
    useAppStore.getState().finishSession(sessionId);
    useAppStore.getState().swapSessionExercise(sessionId, id, SQUAT);
    expect(useAppStore.getState().sessions[0].exercises[0].exerciseId).toBe(BENCH);
  });
});

describe("exercise notes that follow the exercise", () => {
  beforeEach(reset);

  function twoDaysWithBench() {
    const s = useAppStore.getState();
    const folderId = s.addFolder("Split");
    const a = s.addTemplateWorkout(folderId, "A");
    const b = s.addTemplateWorkout(folderId, "B");
    s.addExerciseToTemplate(a, BENCH);
    s.addExerciseToTemplate(b, BENCH);
    return { a, b };
  }

  it("a note typed on a routine day reaches another day and the workouts started from either", () => {
    const { a, b } = twoDaysWithBench();
    const entryA = useAppStore.getState().templateWorkouts[0].exercises[0].id;
    useAppStore.getState().updateTemplateExercise(a, entryA, { notes: "Seat 3, slight arch" });

    expect(useAppStore.getState().exerciseNotes).toMatchObject([
      { id: BENCH, text: "Seat 3, slight arch" },
    ]);
    const sessionId = useAppStore.getState().startSessionFromTemplate(b);
    expect(useAppStore.getState().sessions[0].exercises[0].notes).toBe("Seat 3, slight arch");

    useAppStore.getState().discardSession(sessionId);
    useAppStore.getState().startSession();
    const free = useAppStore.getState().sessions[0];
    useAppStore.getState().addExerciseToSession(free.id, BENCH);
    expect(useAppStore.getState().sessions[0].exercises[0].notes).toBe("Seat 3, slight arch");
  });

  it("a note typed during a workout becomes the exercise's note", () => {
    const { a } = twoDaysWithBench();
    const sessionId = useAppStore.getState().startSessionFromTemplate(a);
    const id = useAppStore.getState().sessions[0].exercises[0].id;
    useAppStore.getState().updateSessionExercise(sessionId, id, { notes: "Felt strong" });
    expect(useAppStore.getState().exerciseNotes[0]).toMatchObject({ id: BENCH, text: "Felt strong" });
  });

  it("the exercise's note wins over an older note saved on a day", () => {
    const { a } = twoDaysWithBench();
    const entryId = useAppStore.getState().templateWorkouts[0].exercises[0].id;
    useAppStore.setState({
      templateWorkouts: useAppStore.getState().templateWorkouts.map((w) =>
        w.id === a
          ? { ...w, exercises: w.exercises.map((e) => ({ ...e, notes: "old day note" })) }
          : w,
      ),
    });
    useAppStore.getState().setExerciseNote(BENCH, "new note");
    useAppStore.getState().startSessionFromTemplate(a);
    expect(entryId).toBeTruthy();
    expect(useAppStore.getState().sessions[0].exercises[0].notes).toBe("new note");
  });

  it("clearing the note keeps it cleared on every day", () => {
    const { a } = twoDaysWithBench();
    useAppStore.getState().setExerciseNote(BENCH, "keep elbows in");
    useAppStore.getState().setExerciseNote(BENCH, "");
    useAppStore.getState().startSessionFromTemplate(a);
    expect(useAppStore.getState().sessions[0].exercises[0].notes).toBe("");
  });

  it("fixing a finished workout's note does not rewrite the exercise's note", () => {
    const { a } = twoDaysWithBench();
    useAppStore.getState().setExerciseNote(BENCH, "keep elbows in");
    const sessionId = useAppStore.getState().startSessionFromTemplate(a);
    useAppStore.getState().finishSession(sessionId);
    const id = useAppStore.getState().sessions[0].exercises[0].id;
    useAppStore.getState().updateSessionExercise(sessionId, id, { notes: "typo fix" });
    expect(useAppStore.getState().exerciseNotes[0].text).toBe("keep elbows in");
    expect(useAppStore.getState().sessions[0].exercises[0].notes).toBe("typo fix");
  });

  it("stamps updatedAt on a change and moves the note to the trash with deletedAt when its exercise is deleted", () => {
    useAppStore.getState().addCustomExercise("Ring Row", "back");
    const id = useAppStore.getState().exercises.find((e) => e.isCustom)!.id;
    useAppStore.getState().setExerciseNote(id, "chest to rings");
    const first = useAppStore.getState().exerciseNotes[0].updatedAt;
    expect(first).toBeGreaterThan(0);
    useAppStore.getState().deleteCustomExercise(id);
    expect(useAppStore.getState().exerciseNotes).toEqual([]);
    expect(useAppStore.getState().trash.exerciseNotes).toMatchObject([
      { id, text: "chest to rings", deletedAt: expect.any(Number) },
    ]);
  });
});

describe("starter routines", () => {
  beforeEach(reset);

  it("only name exercises of the bundled library", () => {
    const slugs = new Set(GUIDE_EXERCISES.map((e) => e.slug));
    for (const starter of STARTER_ROUTINES) {
      for (const day of starter.days) {
        for (const x of day.exercises) expect(slugs.has(x.slug), x.slug).toBe(true);
      }
    }
  });

  it("offers full body, upper / lower and push / pull / legs", () => {
    expect(STARTER_ROUTINES.map((r) => [r.name, r.days.map((d) => d.name)])).toEqual([
      ["Full body", ["Full body A", "Full body B"]],
      ["Upper / lower", ["Upper A", "Lower A", "Upper B", "Lower B"]],
      ["Push / pull / legs", ["Push", "Pull", "Legs"]],
    ]);
  });

  it("adds a routine folder with its days, exercises and set plans, in order", () => {
    const folderId = useAppStore.getState().addStarterRoutine("push-pull-legs");
    const state = useAppStore.getState();
    expect(state.folders).toMatchObject([{ id: folderId, name: "Push / pull / legs" }]);
    const days = state.templateWorkouts.filter((w) => w.folderId === folderId);
    expect(days.map((d) => [d.name, d.position])).toEqual([
      ["Push", 0],
      ["Pull", 1],
      ["Legs", 2],
    ]);
    const push = days[0];
    expect(push.exercises.map((e) => e.exerciseId.replace("guide:", ""))).toEqual([
      "bench-press",
      "overhead-press",
      "incline-dumbbell-press",
      "lateral-raise",
      "tricep-pushdown",
    ]);
    expect(push.exercises[0]).toMatchObject({ repMin: 5, repMax: 8, position: 0 });
    expect(push.exercises[0].sets).toHaveLength(3);
    expect(days.every((d) => d.updatedAt > 0)).toBe(true);
  });

  it("an unknown starter adds nothing", () => {
    expect(useAppStore.getState().addStarterRoutine("nope")).toBeNull();
    expect(useAppStore.getState().folders).toEqual([]);
  });

  it("a plank in a starter is planned in seconds and starts a workout with them", () => {
    const folderId = useAppStore.getState().addStarterRoutine("full-body")!;
    const dayA = useAppStore.getState().templateWorkouts.find((w) => w.folderId === folderId)!;
    const plank = dayA.exercises.find((e) => e.exerciseId === PLANK)!;
    expect(plank.sets.map((x) => x.seconds)).toEqual([45, 45, 45]);
    useAppStore.getState().startSessionFromTemplate(dayA.id);
    const started = useAppStore
      .getState()
      .sessions[0].exercises.find((e) => e.exerciseId === PLANK)!;
    expect(started.sets.map((x) => [x.seconds, x.done])).toEqual([
      [45, false],
      [45, false],
      [45, false],
    ]);
  });
});

describe("assisted exercises start from last time's assistance", () => {
  beforeEach(reset);

  it("seeds today's assistance from the last done workout, not the routine's", () => {
    const s = useAppStore.getState();
    const folderId = s.addFolder("Pull");
    const dayId = s.addTemplateWorkout(folderId, "Pull");
    s.addExerciseToTemplate(dayId, ASSISTED);
    const entryId = useAppStore.getState().templateWorkouts[0].exercises[0].id;
    const setId = useAppStore.getState().templateWorkouts[0].exercises[0].sets[0].id;
    s.updateTemplateSet(dayId, entryId, setId, { assistance: 50 });

    const first = useAppStore.getState().startSessionFromTemplate(dayId);
    expect(useAppStore.getState().sessions[0].exercises[0].sets[0].assistance).toBe(50);
    const e = useAppStore.getState().sessions[0].exercises[0];
    useAppStore.getState().updateSet(first, e.id, e.sets[0].id, { assistance: 35, reps: 6, done: true });
    useAppStore.getState().finishSession(first);

    useAppStore.getState().startSessionFromTemplate(dayId);
    expect(useAppStore.getState().sessions[0].exercises[0].sets[0].assistance).toBe(35);
  });
});

describe("saving the new fields in the version 3 layout", () => {
  function memory() {
    const entries = new Map<string, string>();
    const adapter: KeyValueStorage = {
      getItem: (k) => entries.get(k) ?? null,
      setItem: (k, v) => {
        entries.set(k, v);
      },
      removeItem: (k) => {
        entries.delete(k);
      },
    };
    return { adapter, entries };
  }

  it("round-trips seconds, distance, assistance, swaps, notes and custom types with sync fields", () => {
    const { adapter, entries } = memory();
    const saves = createDebouncedStorage(createVersionedStorage(adapter), 0);
    const open = () => createAppStore(saves);
    const first = open();
    const s = first.getState();
    s.addCustomExercise("Ring Row", "back", false, "bodyweight_reps");
    s.setExerciseNote(PLANK, "Squeeze glutes");
    const sessionId = s.startSession(Date.UTC(2026, 11, 24, 1));
    s.addExercisesToSession(sessionId, [PLANK, RUNNING, ASSISTED]);
    const [plank, run, assisted] = first.getState().sessions[0].exercises;
    s.addSet(sessionId, plank.id);
    const plankSet = first.getState().sessions[0].exercises[0].sets[0].id;
    s.updateSet(sessionId, plank.id, plankSet, { seconds: 75, done: true });
    s.addSet(sessionId, run.id);
    s.addSet(sessionId, assisted.id);
    const runSet = first.getState().sessions[0].exercises[1].sets[0].id;
    const assistSet = first.getState().sessions[0].exercises[2].sets[0].id;
    s.updateSet(sessionId, run.id, runSet, { distanceM: 5000, seconds: 1710, done: true });
    s.updateSet(sessionId, assisted.id, assistSet, { assistance: 35, reps: 6, done: true });
    s.swapSessionExercise(sessionId, plank.id, "guide:side-plank");
    saves.flush();
    expect(entries.has(sessionsKey(STORAGE_KEY, 2026))).toBe(true);

    const second = open();
    const back = second.getState();
    const ring = back.exercises.find((e) => e.isCustom)!;
    expect(ring).toMatchObject({ name: "Ring Row", exerciseType: "bodyweight_reps" });
    expect(back.exerciseNotes).toMatchObject([
      { id: PLANK, text: "Squeeze glutes", updatedAt: expect.any(Number) },
    ]);
    const [p, r, a] = back.sessions[0].exercises;
    expect(p).toMatchObject({ exerciseId: "guide:side-plank", swappedFromExerciseId: PLANK });
    expect(r.sets[0]).toMatchObject({ distanceM: 5000, seconds: 1710 });
    expect(a.sets[0]).toMatchObject({ assistance: 35, reps: 6 });
    expect(back.sessions[0].updatedAt).toBeGreaterThan(0);
  });

  it("drops a set with a negative or non-numeric time, and keeps the rest of the workout", () => {
    const state = sanitizePersistedState({
      sessions: [
        {
          id: "w",
          startedAt: 1,
          endedAt: 2,
          exercises: [
            {
              id: "e",
              exerciseId: PLANK,
              sets: [
                { id: "ok", weight: 0, unit: "lb", reps: 0, done: true, seconds: 60 },
                { id: "neg", weight: 0, unit: "lb", reps: 0, done: true, seconds: -5 },
                { id: "text", weight: 0, unit: "lb", reps: 0, done: true, seconds: "1:00" },
                { id: "far", weight: 0, unit: "lb", reps: 0, done: true, distanceM: Number.NaN },
              ],
            },
          ],
        },
      ],
      exerciseNotes: [
        { id: PLANK, text: "ok", updatedAt: 5 },
        { id: PLANK, text: "duplicate", updatedAt: 6 },
        { id: "", text: "no id" },
        { id: "x", text: 3 },
      ],
      exercises: [
        { id: "c1", name: "A", muscleGroup: "core", isCustom: true, createdAt: 1, exerciseType: "duration" },
        { id: "c2", name: "B", muscleGroup: "core", isCustom: true, createdAt: 1, exerciseType: "nonsense" },
      ],
    });
    expect(state.sessions[0].exercises[0].sets.map((x) => x.id)).toEqual(["ok"]);
    expect(state.exerciseNotes).toEqual([{ id: PLANK, text: "ok", updatedAt: 5 }]);
    expect(state.exercises.map((e) => e.exerciseType)).toEqual(["duration", undefined]);
  });

  it("reads a version 3 snapshot saved before notes existed with no notes", () => {
    expect(sanitizePersistedState({ sessions: [] }).exerciseNotes).toEqual([]);
  });
});
