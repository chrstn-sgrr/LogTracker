// Intent: LOGT-25 part "logging-fixes" - every fix there has a test that fails on the old behavior.
import { beforeEach, describe, expect, it } from "vitest";
import {
  exerciseRecommendation,
  hasDoneSet,
  insertSetAt,
  lastPerformanceFor,
  recommendationChanges,
  resolveWorkoutTimes,
  setHighlights,
  weightInUnit,
} from "./domain";
import {
  computeRecords,
  exerciseSessionRows,
  nextRoutineDay,
  recordSummary,
  recordsBrokenBy,
  sessionRecordBadges,
  workoutsThisWeek,
} from "./progress";
import { useAppStore } from "./store";
import type {
  Folder,
  Session,
  SessionExercise,
  SetEntry,
  TemplateWorkout,
} from "./types";

let n = 0;
function setOf(
  weight: number,
  reps: number,
  extra: Partial<SetEntry> = {},
): SetEntry {
  n += 1;
  return { id: `s${n}`, weight, unit: "lb", reps, done: true, type: "working", ...extra };
}

function entryOf(
  exerciseId: string,
  sets: SetEntry[],
  extra: Partial<SessionExercise> = {},
): SessionExercise {
  n += 1;
  return { id: `e${n}`, exerciseId, sets, position: 0, ...extra };
}

function sessionOf(
  id: string,
  startedAt: number,
  endedAt: number | null,
  exercises: SessionExercise[],
  extra: Partial<Session> = {},
): Session {
  return { id, startedAt, endedAt, exercises, updatedAt: endedAt ?? startedAt, ...extra };
}

const HOUR = 3_600_000;
const at = (y: number, m: number, d: number, h = 18) =>
  new Date(y, m - 1, d, h).getTime();

describe("apply-base: Apply adds the increment to last time's weight", () => {
  it("sets 35 lb after a 30 lb session on a 15 lb routine day", () => {
    const today = entryOf("bench", [setOf(15, 0, { done: false })]);
    const last = entryOf("bench", [setOf(30, 8)]);
    const { updates } = recommendationChanges(today, "progress", last, "chest");
    expect(updates).toEqual([{ setId: today.sets[0].id, patch: { weight: 35 } }]);
  });

  it("converts last time's weight into the set's unit", () => {
    const today = entryOf("bench", [setOf(0, 0, { unit: "kg", done: false })]);
    const last = entryOf("bench", [setOf(100, 8, { unit: "kg" })]);
    const { updates } = recommendationChanges(today, "progress", last, "chest");
    expect(updates[0].patch.weight).toBeCloseTo(102.5, 6);
  });
});

describe("skipped-last: last time ignores entries with no done sets", () => {
  it("falls back to the last session where the exercise was done", () => {
    const sessions = [
      sessionOf("new", 300, 301, [entryOf("bench", [setOf(30, 0, { done: false })])]),
      sessionOf("old", 100, 101, [entryOf("bench", [setOf(100, 5)])]),
    ];
    expect(lastPerformanceFor("bench", sessions)?.sets[0].weight).toBe(100);
  });

  it("is null when no session ever had a done set", () => {
    const sessions = [
      sessionOf("new", 300, 301, [entryOf("bench", [setOf(30, 0, { done: false })])]),
    ];
    expect(lastPerformanceFor("bench", sessions)).toBeNull();
  });
});

describe("e1rm-cap: 1RM uses working, AMRAP and failure sets of 12 reps or fewer", () => {
  const history = [
    sessionOf("a", at(2026, 12, 1) - HOUR, at(2026, 12, 1), [
      entryOf("bench", [
        setOf(185, 5),
        setOf(135, 20, { type: "dropset" }),
        setOf(135, 15),
        setOf(100, 8, { type: "backoff" }),
      ]),
    ]),
  ];

  it("scores the 185 x 5 top set, not the 135 x 20 drop set", () => {
    const records = computeRecords(history).get("bench")!;
    expect(records.bestOneRepMax).toBeCloseTo(185 * (1 + 5 / 30), 6);
    const [row] = exerciseSessionRows("bench", history, "lb");
    expect(row.oneRepMax).toBeCloseTo(185 * (1 + 5 / 30), 6);
    expect(row.bestSet?.weight).toBe(185);
  });

  it("does not badge a 1RM record from a long set", () => {
    const records = computeRecords(history).get("bench")!;
    expect(
      recordsBrokenBy(records, { weight: 140, unit: "lb", reps: 20, type: "working" }),
    ).not.toContain("oneRepMax");
  });

  it("counts AMRAP and failure sets within 12 reps", () => {
    const sessions = [
      sessionOf("a", 1, 2, [
        entryOf("bench", [setOf(100, 10, { type: "amrap" }), setOf(120, 6, { type: "failure" })]),
      ]),
    ];
    expect(computeRecords(sessions).get("bench")!.bestOneRepMax).toBeCloseTo(144, 6);
  });
});

describe("bodyweight-progress: pages chart best reps and set rep records", () => {
  const ids = new Set(["pullup"]);
  const sessions = [
    sessionOf("a", at(2026, 12, 1) - HOUR, at(2026, 12, 1), [
      entryOf("pullup", [setOf(0, 8), setOf(0, 6)]),
    ]),
    sessionOf("b", at(2026, 12, 8) - HOUR, at(2026, 12, 8), [
      entryOf("pullup", [setOf(0, 9), setOf(10, 5)]),
    ]),
  ];

  it("keeps +0 sets as records and summarizes most reps", () => {
    const records = computeRecords(sessions, ids).get("pullup")!;
    expect(recordSummary(records, "lb")?.mostReps).toEqual({ reps: 9, weight: 0 });
  });

  it("badges a rep record at +0 lb", () => {
    const badges = sessionRecordBadges(sessions[1], sessions, ids);
    expect(badges.get(sessions[1].exercises[0].sets[0].id)).toEqual(["reps"]);
  });

  it("never estimates a 1RM from reps alone", () => {
    expect(computeRecords(sessions, ids).get("pullup")!.bestOneRepMax).toBe(0);
  });

  it("picks the best set by reps and reports best reps per session", () => {
    const rows = exerciseSessionRows("pullup", sessions, "lb", true);
    expect(rows.map((r) => r.bestReps)).toEqual([9, 8]);
    const newest = rows.find((r) => r.sessionId === "b")!;
    expect(newest.bestSet).toMatchObject({ reps: 9, weight: 0 });
  });
});

describe("empty-finish: an empty workout never advances Next up", () => {
  const folders: Folder[] = [{ id: "f", name: "Split", createdAt: 1, updatedAt: 1 }];
  const days: TemplateWorkout[] = ["a", "b"].map((id) => ({
    id,
    name: id,
    folderId: "f",
    exercises: [],
    createdAt: 1,
    updatedAt: 1,
    position: 0,
  }));
  const now = at(2026, 12, 23);

  it("keeps Next up on the same day and out of the week count", () => {
    const empty = sessionOf("e", now - 2 * HOUR, now - HOUR, [entryOf("bench", [setOf(100, 0, { done: false })])], { templateId: "a" });
    expect(hasDoneSet(empty)).toBe(false);
    expect(nextRoutineDay([empty], folders, days)?.template.id).toBe("a");
    expect(workoutsThisWeek([empty], now)).toBe(0);
  });

  it("still advances after a workout with a done set", () => {
    const real = sessionOf("r", now - 2 * HOUR, now - HOUR, [entryOf("bench", [setOf(100, 5)])], { templateId: "a" });
    expect(nextRoutineDay([real], folders, days)?.template.id).toBe("b");
  });
});

describe("unit-blank: routine weights saved in the other unit show converted", () => {
  it("shows 100 kg as 220.5 lb", () => {
    expect(weightInUnit(100, "kg", "lb")).toBe(220.5);
    expect(weightInUnit(45, "lb", "lb")).toBe(45);
  });
});

describe("progression: weight goes up once every working set reaches the top of the range", () => {
  const base = {
    muscleGroup: "chest" as const,
    readiness: null,
    unit: "lb" as const,
    beforePreviousEntry: null,
  };
  const current = entryOf("bench", [setOf(100, 0, { done: false })], { targetRepMin: 8, targetRepMax: 12 });

  it("repeats while a set is under the top", () => {
    const previous = entryOf("bench", [setOf(100, 12), setOf(100, 10), setOf(100, 12)]);
    const advice = exerciseRecommendation({ ...base, currentEntry: current, previousEntry: previous });
    expect(advice.action).toBe("maintain");
    expect(advice.detail).toContain("12 reps");
  });

  it("progresses at the top on every working set", () => {
    const previous = entryOf("bench", [setOf(100, 12), setOf(100, 12), setOf(100, 13)]);
    const advice = exerciseRecommendation({ ...base, currentEntry: current, previousEntry: previous });
    expect(advice.action).toBe("progress");
  });

  it("marks a heavier set that stays in the range green after a top-of-range session", () => {
    const highlights = setHighlights(
      { weight: 105, unit: "lb", reps: 8, type: "working" },
      { weight: 100, unit: "lb", reps: 12, type: "working" },
      false,
      { min: 8, max: 12 },
    );
    expect(highlights).toEqual({ weight: "green", reps: "green" });
  });
});

describe("store fixes", () => {
  beforeEach(() => {
    useAppStore.setState({
      exercises: [],
      sessions: [],
      activeSessionId: null,
      restEndsAt: null,
      unit: "lb",
      warmupScheme: [
        { percent: 50, reps: "6-10" },
        { percent: 80, reps: "2-6" },
      ],
      folders: [],
      templateWorkouts: [],
    });
  });

  function openWorkoutWithSets(autoWarmups: boolean) {
    const store = useAppStore.getState();
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, "bench");
    const entryId = useAppStore.getState().sessions[0].exercises[0].id;
    store.updateSessionExercise(sessionId, entryId, { autoWarmups });
    store.addSet(sessionId, entryId, "working");
    store.addSet(sessionId, entryId, "working");
    const sets = () => useAppStore.getState().sessions[0].exercises[0].sets;
    for (const s of sets()) {
      useAppStore.getState().updateSet(sessionId, entryId, s.id, { weight: 100 });
    }
    return { sessionId, entryId, sets };
  }

  it("warmup-retype: keeps a set retyped as warmup beside the two auto warmups", () => {
    const { sessionId, entryId, sets } = openWorkoutWithSets(true);
    const working = sets().filter((s) => s.type === "working");
    expect(sets().filter((s) => s.type === "warmup")).toHaveLength(2);
    useAppStore.getState().updateSet(sessionId, entryId, working[0].id, {
      type: "warmup",
      reps: 5,
      done: true,
    });
    const warmups = sets().filter((s) => s.type === "warmup");
    expect(warmups).toHaveLength(3);
    expect(warmups.some((s) => s.id === working[0].id && s.reps === 5 && s.done)).toBe(true);
  });

  it("double-start: a second Start opens the open workout", () => {
    const store = useAppStore.getState();
    const first = store.startSession();
    expect(store.startSession()).toBe(first);
    const folderId = store.addFolder("Push");
    const day = store.addTemplateWorkout(folderId, "Day");
    expect(store.startSessionFromTemplate(day)).toBe(first);
    expect(useAppStore.getState().sessions).toHaveLength(1);
  });

  it("remove-undo: restoring a set puts it back where it was", () => {
    const { sessionId, entryId, sets } = openWorkoutWithSets(false);
    const [a, b] = sets();
    useAppStore.getState().removeSet(sessionId, entryId, a.id);
    expect(sets().map((s) => s.id)).toEqual([b.id]);
    useAppStore.getState().restoreSet(sessionId, entryId, a, 0);
    expect(sets().map((s) => s.id)).toEqual([a.id, b.id]);
    expect(insertSetAt([b], a, 9).map((s) => s.id)).toEqual([b.id, a.id]);
  });

  it("edit-finished: ticks, adds, removes sets and moves the times", () => {
    const store = useAppStore.getState();
    const sessionId = store.startSession(1_000_000);
    store.addExerciseToSession(sessionId, "bench");
    const entryId = useAppStore.getState().sessions[0].exercises[0].id;
    store.addSet(sessionId, entryId, "working");
    store.finishSession(sessionId);
    const read = () => useAppStore.getState().sessions[0];
    const firstSet = read().exercises[0].sets[0];

    useAppStore.getState().editFinishedSet(sessionId, entryId, firstSet.id, { done: true });
    expect(read().exercises[0].sets[0].done).toBe(true);

    useAppStore.getState().addFinishedSet(sessionId, entryId);
    expect(read().exercises[0].sets).toHaveLength(2);
    useAppStore.getState().removeFinishedSet(sessionId, entryId, firstSet.id);
    expect(read().exercises[0].sets.map((s) => s.id)).not.toContain(firstSet.id);

    const times = resolveWorkoutTimes(read().startedAt, "09:30", "10:45")!;
    useAppStore.getState().editFinishedTimes(sessionId, times.startedAt, times.endedAt);
    expect(read().endedAt! - read().startedAt).toBe(75 * 60_000);
    useAppStore.getState().editFinishedTimes(sessionId, 5_000, 1_000);
    expect(read().startedAt).toBe(times.startedAt);
  });

  it("edit-finished: leaves an open workout alone", () => {
    const store = useAppStore.getState();
    const sessionId = store.startSession();
    store.addExerciseToSession(sessionId, "bench");
    const entryId = useAppStore.getState().sessions[0].exercises[0].id;
    store.addFinishedSet(sessionId, entryId);
    expect(useAppStore.getState().sessions[0].exercises[0].sets).toHaveLength(0);
  });

  it("start-weights: last time's weights win and routine weights seed the first time", () => {
    const store = useAppStore.getState();
    const folderId = store.addFolder("Push");
    const day = store.addTemplateWorkout(folderId, "Day");
    store.addExerciseToTemplate(day, "bench");
    const template = useAppStore.getState().templateWorkouts[0];
    const te = template.exercises[0];
    store.updateTemplateSet(day, te.id, te.sets[0].id, { weight: 15, unit: "lb" });
    store.addSetToTemplate(day, te.id, "working");
    const withSecond = useAppStore.getState().templateWorkouts[0].exercises[0].sets;
    store.updateTemplateSet(day, te.id, withSecond[1].id, { weight: 15, unit: "lb" });

    const first = store.startSessionFromTemplate(day);
    const firstSets = useAppStore.getState().sessions[0].exercises[0].sets;
    expect(firstSets.map((s) => s.weight)).toEqual([15, 15]);

    const entryId = useAppStore.getState().sessions[0].exercises[0].id;
    useAppStore.getState().updateSet(first, entryId, firstSets[0].id, { weight: 30, reps: 8, done: true });
    useAppStore.getState().finishSession(first);

    store.startSessionFromTemplate(day);
    const secondSets = useAppStore.getState().sessions[0].exercises[0].sets;
    expect(secondSets.map((s) => [s.weight, s.unit])).toEqual([
      [30, "lb"],
      [15, "lb"],
    ]);
  });
});
