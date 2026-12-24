import { describe, expect, it } from "vitest";
import {
  DEFAULT_WARMUP_SCHEME,
  REST_ADJUST_SECONDS,
  REST_OPTIONS,
  canApplyRecommendation,
  chartPoints,
  countSessionsUsing,
  convertWeight,
  exerciseRecommendation,
  exerciseEquipment,
  formatDaysAgo,
  adjustedRestEnd,
  formatElapsed,
  restRemainingSeconds,
  formatRestDuration,
  formatSetLoad,
  formatSetSummary,
  formatRepRange,
  formatTargets,
  formatWeight,
  formatWholeWeight,
  sentenceCase,
  weightInputText,
  generateWarmups,
  groupExercises,
  hasLoggedSets,
  heaviestWorkingSet,
  isBodyweightExercise,
  lastDoneAt,
  lastPerformanceFor,
  matchingPrevSet,
  moveItem,
  normalizeBrand,
  progressionIncrement,
  readinessLabel,
  readinessScore,
  readinessSummary,
  recentExerciseIds,
  recommendationChanges,
  readinessStatus,
  roundWarmupWeight,
  routineDayAction,
  sessionSetCounts,
  sessionVolume,
  setHighlights,
  workingSetNumbers,
} from "./domain";
import type {
  Exercise,
  MuscleGroup,
  ReadinessCheckIn,
  Session,
  SessionExercise,
  SetEntry,
  Unit,
} from "./types";

function session(startedAt: number, entries: SessionExercise[]): Session {
  return { id: `s${startedAt}`, startedAt, endedAt: null, exercises: entries, updatedAt: startedAt };
}

function entry(
  exerciseId: string,
  sets: [weight: number, reps: number, done: boolean, unit?: Unit][],
  machineBrand?: string,
): SessionExercise {
  return {
    id: `e-${exerciseId}-${JSON.stringify(sets)}-${machineBrand ?? ""}`,
    exerciseId,
    machineBrand,
    position: 0,
    sets: sets.map(([weight, reps, done, unit], i) => ({
      id: `${i}`,
      weight,
      unit: unit ?? "lb",
      reps,
      done,
    })),
  };
}

describe("lastPerformanceFor", () => {
  const sessions = [
    session(300, [entry("bench", [[100, 5, true]])]),
    session(200, [entry("squat", [[200, 5, true]]), entry("bench", [[95, 8, true]])]),
    session(100, [entry("bench", [[80, 10, true]])]),
  ];

  it("returns the most recent session's entry", () => {
    expect(lastPerformanceFor("bench", sessions)?.sets[0]).toMatchObject({
      weight: 100,
      reps: 5,
    });
  });

  it("ignores sessions started at or after beforeStartedAt", () => {
    const result = lastPerformanceFor("bench", sessions, 300);
    expect(result?.sets[0]).toMatchObject({ weight: 95, reps: 8 });
  });

  it("returns null for unknown exercise", () => {
    expect(lastPerformanceFor("nope", sessions)).toBeNull();
  });

  it("separates progression by machine brand", () => {
    const branded = [
      session(300, [entry("pec", [[100, 8, true]], "Life Fitness")]),
      session(200, [entry("pec", [[80, 10, true]], "Hammer Strength")]),
      session(100, [entry("pec", [[60, 12, true]])]),
    ];
    expect(
      lastPerformanceFor("pec", branded, undefined, "hammer strength")?.sets[0],
    ).toMatchObject({ weight: 80 });
    expect(
      lastPerformanceFor("pec", branded, undefined, "  LIFE   FITNESS ")?.sets[0],
    ).toMatchObject({ weight: 100 });
    expect(lastPerformanceFor("pec", branded)?.sets[0]).toMatchObject({
      weight: 60,
    });
  });

  it("skips entries with zero sets", () => {
    const withEmpty = [session(400, [entry("bench", [])]), ...sessions];
    expect(lastPerformanceFor("bench", withEmpty, 300)?.sets[0]).toMatchObject({
      weight: 95,
    });
  });
});

describe("normalizeBrand", () => {
  it("trims, collapses whitespace, and lowercases", () => {
    expect(normalizeBrand("  Life   Fitness ")).toBe("life fitness");
    expect(normalizeBrand(undefined)).toBe("");
    expect(normalizeBrand("")).toBe("");
  });
});

describe("sessionVolume", () => {
  it("sums only completed sets", () => {
    const s = session(1, [entry("x", [[100, 5, true], [50, 10, false], [80, 3, true]])]);
    expect(sessionVolume(s, "lb")).toBe(100 * 5 + 80 * 3);
  });

  it("ignores warmup sets", () => {
    const s = session(1, [entry("x", [[100, 5, true], [50, 10, true]])]);
    s.exercises[0].sets[1].type = "warmup";
    expect(sessionVolume(s, "lb")).toBe(500);
  });

  it("converts sets entered in another unit", () => {
    const s = session(1, [entry("x", [[100, 5, true, "kg"]])]);
    expect(sessionVolume(s, "lb")).toBeCloseTo(
      convertWeight(100, "kg", "lb") * 5,
      6,
    );
  });
});

describe("convertWeight", () => {
  it("round-trips lb -> kg -> lb", () => {
    const kg = convertWeight(225, "lb", "kg");
    expect(convertWeight(kg, "kg", "lb")).toBeCloseTo(225, 6);
  });

  it("is identity when units match", () => {
    expect(convertWeight(100, "kg", "kg")).toBe(100);
  });
});

describe("rest options", () => {
  it("steps 30s from 30 up to 5 minutes", () => {
    expect(REST_OPTIONS).toEqual([30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
  });

  it("formats as m:ss", () => {
    expect(formatRestDuration(30)).toBe("0:30");
    expect(formatRestDuration(60)).toBe("1:00");
    expect(formatRestDuration(90)).toBe("1:30");
    expect(formatRestDuration(300)).toBe("5:00");
  });
});

describe("chartPoints", () => {
  it("returns no points without values or room", () => {
    expect(chartPoints([], 100, 100)).toEqual([]);
    expect(chartPoints([80], 10, 100)).toEqual([]);
  });

  it("centers a single point", () => {
    expect(chartPoints([80], 100, 100)).toEqual([{ x: 50, y: 50 }]);
  });

  it("puts higher values higher on screen, inside the plot bounds", () => {
    const points = chartPoints([70, 80, 75], 100, 100);
    expect(points).toHaveLength(3);
    expect(points[1].y).toBeLessThan(points[0].y);
    expect(points[1].y).toBeGreaterThanOrEqual(8);
    expect(points[0].y).toBeLessThanOrEqual(92);
    expect(points[0].x).toBeGreaterThanOrEqual(6);
    expect(points[2].x).toBeLessThanOrEqual(94);
  });
});

describe("setHighlights", () => {
  const set = (weight: number, reps: number, unit: Unit = "lb") => ({
    weight,
    unit,
    reps,
  });

  it("highlights reps on rep progression with the same weight", () => {
    expect(setHighlights(set(225, 7), set(225, 5))).toEqual({
      weight: null,
      reps: "purple",
    });
    expect(setHighlights(set(225, 6), set(225, 5))).toEqual({
      weight: null,
      reps: "green",
    });
  });

  it("highlights weight when weight drives the progression", () => {
    expect(setHighlights(set(300, 5), set(225, 5))).toEqual({
      weight: "green",
      reps: null,
    });
    expect(setHighlights(set(300, 5), set(200, 6))).toEqual({
      weight: "green",
      reps: null,
    });
  });

  it("highlights both boxes when trading weight for reps progresses", () => {
    expect(setHighlights(set(350, 8), set(500, 3))).toEqual({
      weight: "purple",
      reps: "purple",
    });
    expect(setHighlights(set(350, 6), set(500, 3))).toEqual({
      weight: "green",
      reps: "green",
    });
  });

  it("highlights changed boxes yellow without progression", () => {
    expect(setHighlights(set(350, 5), set(500, 3))).toEqual({
      weight: "yellow",
      reps: "yellow",
    });
    expect(setHighlights(set(230, 5), set(225, 5))).toEqual({
      weight: "yellow",
      reps: null,
    });
    expect(setHighlights(set(225, 4), set(225, 5))).toEqual({
      weight: null,
      reps: "yellow",
    });
    expect(setHighlights(set(225, 5), set(225, 5))).toEqual({
      weight: "yellow",
      reps: "yellow",
    });
  });

  it("converts units before comparing", () => {
    const prev = set(100, 5, "kg");
    const curr = set(convertWeight(110, "kg", "lb"), 6, "lb");
    expect(setHighlights(curr, prev)).toEqual({
      weight: "green",
      reps: "green",
    });
  });

  it("returns no highlights when a set is not comparable", () => {
    const none = { weight: null, reps: null };
    expect(setHighlights(set(0, 5), set(100, 5))).toEqual(none);
    expect(setHighlights(set(100, 0), set(100, 5))).toEqual(none);
    expect(setHighlights(set(100, 5), set(100, 0))).toEqual(none);
    expect(
      setHighlights({ ...set(225, 6), type: "warmup" }, set(225, 5)),
    ).toEqual(none);
    expect(
      setHighlights(set(225, 6), { ...set(225, 5), type: "warmup" }),
    ).toEqual(none);
  });
});

describe("matchingPrevSet", () => {
  const set = (id: string, warmup = false): SetEntry => ({
    id,
    weight: 100,
    unit: "lb",
    reps: 5,
    done: true,
    type: warmup ? "warmup" : "working",
  });

  it("pairs sets by kind and order, ignoring working subtypes", () => {
    const current = [
      set("c1", true),
      set("c2"),
      { ...set("c3"), type: "dropset" as const },
    ];
    const previous = [set("p1", true), set("p2", true), set("p3"), set("p4")];
    expect(matchingPrevSet(current, 0, previous)?.id).toBe("p1");
    expect(matchingPrevSet(current, 1, previous)?.id).toBe("p3");
    expect(matchingPrevSet(current, 2, previous)?.id).toBe("p4");
  });

  it("returns null without a matching set", () => {
    expect(matchingPrevSet([set("c1", true)], 0, [set("p1")])).toBeNull();
    expect(matchingPrevSet([set("c1")], 0, undefined)).toBeNull();
  });
});

describe("warmup generator", () => {
  it("defaults to 50% x 6-10 then 80% x 2-6", () => {
    expect(DEFAULT_WARMUP_SCHEME).toEqual([
      { percent: 50, reps: "6-10" },
      { percent: 80, reps: "2-6" },
    ]);
    expect(generateWarmups(225, "lb", DEFAULT_WARMUP_SCHEME)).toEqual([
      { weight: 115, unit: "lb", targetReps: "6-10" },
      { weight: 180, unit: "lb", targetReps: "2-6" },
    ]);
  });

  it("rounds to plates per unit and skips empty steps", () => {
    expect(roundWarmupWeight(112.5, "lb")).toBe(115);
    expect(roundWarmupWeight(43.75, "kg")).toBe(45);
    expect(
      generateWarmups(100, "kg", [
        { percent: 50, reps: "5" },
        { percent: 0, reps: "10" },
      ]),
    ).toEqual([{ weight: 50, unit: "kg", targetReps: "5" }]);
    expect(generateWarmups(0, "lb", DEFAULT_WARMUP_SCHEME)).toEqual([]);
  });

  it("picks the heaviest non-warmup set, converting units", () => {
    const sets: Pick<SetEntry, "weight" | "unit" | "type">[] = [
      { weight: 300, unit: "lb", type: "warmup" },
      { weight: 200, unit: "lb", type: "working" },
      { weight: 0, unit: "lb", type: "working" },
      { weight: 225, unit: "lb", type: "dropset" },
      { weight: 110, unit: "kg", type: "backoff" },
    ];
    expect(heaviestWorkingSet(sets)).toMatchObject({
      weight: 110,
      unit: "kg",
    });
  });
});

describe("readiness and recommendations", () => {
  const readiness = (patch: Partial<ReadinessCheckIn> = {}): ReadinessCheckIn => ({
    sleep: "okay",
    soreness: "none",
    soreMuscles: [],
    nutrition: "met",
    preWorkoutMeal: true,
    stress: "moderate",
    ...patch,
  });

  it("scores readiness and maps it to a status", () => {
    expect(readinessScore(readiness())).toBe(0);
    expect(readinessStatus(readiness())).toBe("ready");
    expect(readinessStatus(readiness({ sleep: "poor" }))).toBe("reduced");
    expect(
      readinessStatus(readiness({ sleep: "poor", soreness: "severe" })),
    ).toBe("low");
    expect(readinessStatus(null)).toBe("unknown");
  });

  it("uses larger increments for legs and kilograms", () => {
    expect(progressionIncrement("chest", "lb")).toBe(5);
    expect(progressionIncrement("legs", "lb")).toBe(10);
    expect(progressionIncrement("chest", "kg")).toBe(2.5);
    expect(progressionIncrement("legs", "kg")).toBe(5);
  });

  const current = (sets: [number, number, boolean][], targetRepMin = 0): SessionExercise => ({
    ...entry("bench", sets),
    targetRepMin,
  });

  it("reduces when joint pain is flagged", () => {
    const currentEntry = current([[225, 5, true]]);
    currentEntry.sets[0].jointPain = true;
    expect(
      exerciseRecommendation({
        currentEntry,
        previousEntry: current([[225, 5, true]]),
        beforePreviousEntry: null,
        muscleGroup: "chest",
        readiness: null,
        unit: "lb",
      }),
    ).toMatchObject({ action: "reduce", title: "Ease off" });
  });

  it("reduces for a severely sore muscle group", () => {
    expect(
      exerciseRecommendation({
        currentEntry: current([[225, 8, true]], 8),
        previousEntry: current([[225, 8, true]], 8),
        beforePreviousEntry: null,
        muscleGroup: "chest",
        readiness: readiness({ soreness: "severe", soreMuscles: ["chest"] }),
        unit: "lb",
      }),
    ).toMatchObject({ action: "reduce", title: "Sore muscle group" });
  });

  it("holds steady for mild soreness or reduced readiness", () => {
    const previousEntry = current([[225, 8, true]], 8);
    expect(
      exerciseRecommendation({
        currentEntry: current([], 8),
        previousEntry,
        beforePreviousEntry: null,
        muscleGroup: "chest",
        readiness: readiness({ soreness: "mild", soreMuscles: ["chest"] }),
        unit: "lb",
      }),
    ).toMatchObject({ action: "maintain", title: "Hold steady" });
    expect(
      exerciseRecommendation({
        currentEntry: current([], 8),
        previousEntry,
        beforePreviousEntry: null,
        muscleGroup: "chest",
        readiness: readiness({ sleep: "poor" }),
        unit: "lb",
      }),
    ).toMatchObject({ action: "maintain" });
  });

  it("progresses when the rep target was hit", () => {
    const recommendation = exerciseRecommendation({
      currentEntry: current([], 8),
      previousEntry: current([[225, 8, true], [225, 8, true]], 8),
      beforePreviousEntry: null,
      muscleGroup: "chest",
      readiness: readiness(),
      unit: "lb",
    });
    expect(recommendation).toMatchObject({ action: "progress" });
    expect(recommendation.detail).toContain("5 lb");
  });

  it("repeats when the target was missed", () => {
    expect(
      exerciseRecommendation({
        currentEntry: current([], 8),
        previousEntry: current([[225, 6, true]], 8),
        beforePreviousEntry: null,
        muscleGroup: "chest",
        readiness: readiness(),
        unit: "lb",
      }),
    ).toMatchObject({ action: "maintain", title: "Repeat last session" });
  });

  it("falls back to beating the session before when no target exists", () => {
    expect(
      exerciseRecommendation({
        currentEntry: current([]),
        previousEntry: current([[225, 6, true]]),
        beforePreviousEntry: current([[225, 5, true]]),
        muscleGroup: "chest",
        readiness: readiness(),
        unit: "lb",
      }),
    ).toMatchObject({ action: "progress" });
    expect(
      exerciseRecommendation({
        currentEntry: current([]),
        previousEntry: current([[225, 6, true]]),
        beforePreviousEntry: null,
        muscleGroup: "chest",
        readiness: readiness(),
        unit: "lb",
      }),
    ).toMatchObject({ action: "maintain" });
  });
});

describe("groupExercises", () => {
  const ex = (
    name: string,
    muscleGroup: MuscleGroup,
    equipment?: string,
    isMachine = false,
  ): Exercise => ({
    id: name,
    name,
    muscleGroup,
    isCustom: equipment === undefined,
    isMachine,
    equipment,
    createdAt: 0,
    updatedAt: 0,
  });

  const exercises = [
    ex("Bench Press", "chest", "Barbell"),
    ex("Pec Deck", "chest", "Machine"),
    ex("Dumbbell Fly", "chest", "Dumbbell"),
    ex("Push-up", "chest", "Bodyweight"),
    ex("My Machine", "chest", undefined, true),
    ex("Bicep Curl", "arms", "Dumbbell"),
  ];

  it("groups by muscle group, then equipment order", () => {
    const groups = groupExercises(exercises, "");
    expect(groups.map((g) => g.muscleGroup)).toEqual(["chest", "arms"]);
    expect(groups[0].equipmentGroups.map((g) => g.equipment)).toEqual([
      "Dumbbell",
      "Machine",
      "Bodyweight",
      "Barbell",
    ]);
    expect(groups[0].equipmentGroups[1].exercises.map((e) => e.name)).toEqual([
      "My Machine",
      "Pec Deck",
    ]);
  });

  it("filters by name and drops empty groups", () => {
    const groups = groupExercises(exercises, "curl");
    expect(groups).toHaveLength(1);
    expect(groups[0].muscleGroup).toBe("arms");
    expect(groups[0].equipmentGroups[0].exercises[0].name).toBe("Bicep Curl");
  });
});

describe("formatWeight", () => {
  it("drops trailing .0", () => {
    expect(formatWeight(100.0, "lb")).toBe("100 lb");
  });

  it("keeps one decimal when needed", () => {
    expect(formatWeight(102.25, "lb")).toBe("102.3 lb");
  });

  // LOGT polish "visual-cleanup": volumes get thousands separators.
  it("groups thousands, keeping the decimal", () => {
    expect(formatWeight(12430, "lb")).toBe("12,430 lb");
    expect(formatWeight(1234567.5, "kg")).toBe("1,234,567.5 kg");
    expect(formatWeight(999, "lb")).toBe("999 lb");
  });
});

// Polish "weight-width": a 26.25 kg plate must not show as 26.2 or 26.3.
describe("weights with two decimals", () => {
  it("keeps up to two decimals in a set's load", () => {
    expect(formatSetLoad(26.25, "kg", false)).toBe("26.25 kg");
    expect(formatSetLoad(135, "lb", false)).toBe("135 lb");
    expect(formatSetLoad(0, "lb", true)).toBe("+0 lb");
  });

  it("keeps two decimals in the Prev line text", () => {
    const set = { weight: 26.25, unit: "kg" as const, reps: 8, type: "working" as const };
    expect(formatSetSummary(set, "weight_reps")).toBe("26.25 kg × 8");
  });

  it("formatWeight takes the decimals to keep", () => {
    expect(formatWeight(26.25, "kg", 2)).toBe("26.25 kg");
    expect(formatWeight(26.254, "kg", 2)).toBe("26.25 kg");
    expect(formatWeight(26.25, "kg")).toBe("26.3 kg");
  });

  it("writes the text of a weight box without trailing zeros", () => {
    expect(weightInputText(26.25)).toBe("26.25");
    expect(weightInputText(100)).toBe("100");
    expect(weightInputText(57.870000001)).toBe("57.87");
    expect(weightInputText(0)).toBe("");
  });
});

// Polish "whole-volume": mixed lb and kg sets gave 3,548.9 lb, and the finish summary cut it.
describe("formatWholeWeight", () => {
  it("rounds to a whole number with grouped thousands", () => {
    expect(formatWholeWeight(3548.9, "lb")).toBe("3,549 lb");
    expect(formatWholeWeight(22425.4, "lb")).toBe("22,425 lb");
    expect(formatWholeWeight(183.7, "lb")).toBe("184 lb");
    expect(formatWholeWeight(0, "kg")).toBe("0 kg");
  });
});

// Polish "targets-line": rep range and rest fold into one line.
describe("formatTargets", () => {
  it("joins the rep range and rest", () => {
    expect(formatTargets(8, 12, 120)).toBe("8–12 reps · 2:00 rest");
    expect(formatTargets(5, 5, 90)).toBe("5 reps · 1:30 rest");
  });

  it("says so when no rep range is set", () => {
    expect(formatTargets(0, 0, 60)).toBe("No rep range · 1:00 rest");
  });

  it("reads one-sided ranges", () => {
    expect(formatRepRange(8, 0)).toBe("8+");
    expect(formatRepRange(0, 12)).toBe("up to 12");
    expect(formatRepRange(0, 0)).toBeNull();
  });
});

// Polish "consistent-text": muscle groups read "Legs", not "legs".
describe("sentenceCase", () => {
  it("raises only the first letter", () => {
    expect(sentenceCase("legs")).toBe("Legs");
    expect(sentenceCase("rear delts")).toBe("Rear delts");
    expect(sentenceCase("")).toBe("");
  });
});

const day = (y: number, m: number, d: number, h = 12) =>
  new Date(y, m - 1, d, h).getTime();

const doneSession = (id: string, templateId: string | undefined, endedAt: number | null, exerciseIds: string[] = []): Session => ({
  id,
  startedAt: (endedAt ?? 0) - 3_600_000,
  endedAt,
  templateId,
  exercises: exerciseIds.length
    ? exerciseIds.map((exerciseId, i) => ({ id: `${id}-${i}`, exerciseId, sets: [], position: i }))
    : [{ id: `${id}-0`, exerciseId: "bench", position: 0, sets: [{ id: `${id}-s`, weight: 100, unit: "lb", reps: 5, done: true }] }],
  updatedAt: endedAt ?? 0,
});

describe("routine day history", () => {
  // LOGT polish "routine-page": each day shows when it was last done.
  it("finds the latest finished workout from a day", () => {
    const sessions = [
      doneSession("a", "upper", day(2026, 12, 1)),
      doneSession("b", "upper", day(2026, 12, 10)),
      doneSession("c", "lower", day(2026, 12, 20)),
      doneSession("d", "upper", null),
    ];
    expect(lastDoneAt(sessions, "upper")).toBe(day(2026, 12, 10));
    expect(lastDoneAt(sessions, "legs")).toBeNull();
  });

  it("words the gap in calendar days", () => {
    const now = day(2026, 12, 23, 9);
    expect(formatDaysAgo(day(2026, 12, 23, 1), now)).toBe("today");
    expect(formatDaysAgo(day(2026, 12, 22, 23), now)).toBe("yesterday");
    expect(formatDaysAgo(day(2026, 12, 13), now)).toBe("10 days ago");
  });
});

describe("custom exercise helpers", () => {
  // LOGT polish "custom-edit": the delete warning counts workouts using it.
  it("counts workouts that logged an exercise once each", () => {
    const sessions = [
      doneSession("a", undefined, 1, ["x", "x"]),
      doneSession("b", undefined, 2, ["y"]),
    ];
    expect(countSessionsUsing(sessions, "x")).toBe(1);
    expect(countSessionsUsing(sessions, "z")).toBe(0);
  });

  // LOGT polish "library-filter": equipment shows on every row.
  it("labels equipment, falling back to the machine flag", () => {
    const base = { id: "1", name: "n", muscleGroup: "chest", createdAt: 0, updatedAt: 0 } as const;
    expect(exerciseEquipment({ ...base, isCustom: false, equipment: "Barbell" })).toBe("Barbell");
    expect(exerciseEquipment({ ...base, isCustom: true, isMachine: true })).toBe("Machine");
    expect(exerciseEquipment({ ...base, isCustom: true })).toBe("Free weight");
  });
});

describe("working set numbers", () => {
  it("numbers working sets from 1 after two warmups", () => {
    const sets = [
      { type: "warmup" as const },
      { type: "warmup" as const },
      { type: "working" as const },
      {},
      { type: "backoff" as const },
    ];
    expect(workingSetNumbers(sets)).toEqual([null, null, 1, 2, 3]);
  });

  it("counts a warmup added after working sets without shifting them", () => {
    expect(
      workingSetNumbers([{ type: "working" }, { type: "warmup" }, { type: "working" }]),
    ).toEqual([1, null, 2]);
  });
});

describe("routine day action", () => {
  it("continues only the day the open workout started from", () => {
    const open = { templateId: "upper-a" };
    expect(routineDayAction(open, "upper-a")).toBe("continue");
    expect(routineDayAction(open, "lower-a")).toBe("blocked");
  });

  it("starts any day when nothing is open and blocks all days for a free-form workout", () => {
    expect(routineDayAction(null, "lower-a")).toBe("start");
    expect(routineDayAction({}, "lower-a")).toBe("blocked");
  });
});

describe("hasLoggedSets", () => {
  it("is true for a done set or typed reps and false for untouched sets", () => {
    expect(hasLoggedSets(entry("bench", [[135, 0, true]]))).toBe(true);
    expect(hasLoggedSets(entry("bench", [[135, 8, false]]))).toBe(true);
    expect(hasLoggedSets(entry("bench", [[135, 0, false]]))).toBe(false);
    expect(hasLoggedSets(entry("bench", []))).toBe(false);
  });
});

describe("progression advice wording", () => {
  it("says to add the step today, matching what Apply does", () => {
    const hit = (): SessionExercise => ({
      ...entry("bench", [[225, 8, true]]),
      targetRepMin: 8,
    });
    const result = exerciseRecommendation({
      currentEntry: hit(),
      previousEntry: hit(),
      beforePreviousEntry: null,
      muscleGroup: "chest",
      readiness: null,
      unit: "lb",
    });
    expect(result.detail).toMatch(/Add 5 lb today\.$/);
  });
});

describe("recommendationChanges", () => {
  const withType = (
    e: SessionExercise,
    types: (SetEntry["type"])[],
  ): SessionExercise => ({
    ...e,
    sets: e.sets.map((set, i) => ({ ...set, type: types[i] })),
  });

  it("progress adds the muscle group's step to each working set and skips warmups", () => {
    const current = withType(
      entry("bench", [
        [95, 0, false],
        [135, 0, false],
        [135, 0, false],
      ]),
      ["warmup", "working", "working"],
    );
    const previous = entry("bench", [[135, 8, true]]);
    const result = recommendationChanges(current, "progress", previous, "chest");
    expect(result.updates).toEqual([
      { setId: "1", patch: { weight: 140 } },
      { setId: "2", patch: { weight: 140 } },
    ]);
    expect(result.removeSetId).toBeNull();
  });

  it("progress on legs adds 10 lb and borrows last time's weight for an empty set, converting kg", () => {
    const current = entry("squat", [[0, 0, false, "lb"]]);
    const previous = entry("squat", [[100, 5, true, "kg"]]);
    const [update] = recommendationChanges(current, "progress", previous, "legs").updates;
    expect(update.patch.weight).toBeCloseTo(100 * 2.2046226218 + 10, 5);
  });

  it("progress and maintain change nothing without a previous workout", () => {
    const current = entry("bench", [[135, 0, false]]);
    expect(recommendationChanges(current, "progress", null, "chest")).toEqual({
      updates: [],
      removeSetId: null,
    });
    expect(recommendationChanges(current, "maintain", null, "chest").updates).toEqual([]);
  });

  it("maintain copies the matching previous set's weight and unit", () => {
    const current = entry("bench", [[150, 0, false, "lb"]]);
    const previous = entry("bench", [[60, 8, true, "kg"]]);
    expect(recommendationChanges(current, "maintain", previous, "chest").updates).toEqual([
      { setId: "0", patch: { weight: 60, unit: "kg" } },
    ]);
  });

  it("reduce takes about 10% off, rounds to a loadable weight and drops the last working set", () => {
    const current = entry("bench", [
      [200, 5, false],
      [200, 5, false],
      [200, 5, false],
    ]);
    const result = recommendationChanges(current, "reduce", null, "chest");
    expect(result.updates.map((u) => u.patch.weight)).toEqual([180, 180, 180]);
    expect(result.removeSetId).toBe("2");
  });

  it("reduce keeps a single working set", () => {
    const current = entry("bench", [[200, 5, false]]);
    expect(recommendationChanges(current, "reduce", null, "chest").removeSetId).toBeNull();
  });
});

describe("canApplyRecommendation", () => {
  const advice = (action: "progress" | "maintain" | "reduce" | null) => ({
    action,
    title: "t",
    detail: "d",
  });
  it("needs history except for easing off, and needs an action", () => {
    const previous = entry("bench", [[135, 8, true]]);
    expect(canApplyRecommendation(advice("progress"), previous)).toBe(true);
    expect(canApplyRecommendation(advice("progress"), null)).toBe(false);
    expect(canApplyRecommendation(advice("reduce"), null)).toBe(true);
    expect(canApplyRecommendation(advice(null), previous)).toBe(false);
  });
});

describe("readiness labels", () => {
  it("names each status", () => {
    expect(readinessLabel("ready")).toBe("Ready");
    expect(readinessLabel("reduced")).toBe("Reduced readiness");
    expect(readinessLabel("low")).toBe("Low readiness");
    expect(readinessLabel("unknown")).toBe("Not checked in");
  });

  it("summarises a check-in on one line", () => {
    expect(
      readinessSummary({
        sleep: "good",
        soreness: "mild",
        soreMuscles: ["chest", "arms"],
        nutrition: "met",
        preWorkoutMeal: true,
        stress: "low",
      }),
    ).toBe(
      "Sleep good · mild soreness (chest, arms) · Nutrition met · Pre-workout yes · Stress low",
    );
    expect(
      readinessSummary({
        sleep: "poor",
        soreness: "none",
        soreMuscles: [],
        nutrition: "missed",
        preWorkoutMeal: false,
        stress: "high",
      }),
    ).toBe("Sleep poor · No soreness · Nutrition missed · Pre-workout no · Stress high");
  });
});

describe("moveItem", () => {
  const items = [{ id: "a" }, { id: "b" }, { id: "c" }];
  it("swaps an item with its neighbour", () => {
    expect(moveItem(items, "b", -1).map((i) => i.id)).toEqual(["b", "a", "c"]);
    expect(moveItem(items, "b", 1).map((i) => i.id)).toEqual(["a", "c", "b"]);
  });
  it("leaves the list alone at either end or for an unknown id", () => {
    expect(moveItem(items, "a", -1)).toBe(items);
    expect(moveItem(items, "c", 1)).toBe(items);
    expect(moveItem(items, "zzz", 1)).toBe(items);
  });
  it("does not mutate its input", () => {
    moveItem(items, "a", 1);
    expect(items.map((i) => i.id)).toEqual(["a", "b", "c"]);
  });
});

describe("recentExerciseIds", () => {
  it("lists exercises newest session first, each once, up to the limit", () => {
    const sessions = [
      session(100, [entry("squat", [[1, 1, true]])]),
      session(300, [entry("bench", [[1, 1, true]]), entry("row", [[1, 1, true]])]),
      session(200, [entry("bench", [[1, 1, true]]), entry("curl", [[1, 1, true]])]),
    ];
    expect(recentExerciseIds(sessions)).toEqual(["bench", "row", "curl", "squat"]);
    expect(recentExerciseIds(sessions, 2)).toEqual(["bench", "row"]);
  });
});

describe("sessionSetCounts", () => {
  it("counts working sets only", () => {
    const e = entry("bench", [
      [95, 5, true],
      [135, 8, true],
      [135, 8, false],
    ]);
    e.sets[0].type = "warmup";
    expect(sessionSetCounts(session(1, [e]))).toEqual({ done: 1, total: 2 });
  });
});

describe("formatElapsed", () => {
  it("shows minutes and seconds under an hour, then hours", () => {
    expect(formatElapsed(0)).toBe("0:00");
    expect(formatElapsed(65_000)).toBe("1:05");
    expect(formatElapsed(3_723_000)).toBe("1:02:03");
    expect(formatElapsed(-5)).toBe("0:00");
  });
});

// Captain's pick "bodyweight-reps" (LOGT-15 question 6): sets log reps with an
// optional added weight, progress is judged by reps, volume stays at the added
// weight only, and 0 lb is never shown.
describe("bodyweight exercises", () => {
  const set = (weight: number, reps: number) => ({
    weight,
    unit: "lb" as Unit,
    reps,
  });

  it("is decided by the guide's exercise type", () => {
    expect(isBodyweightExercise({ exerciseType: "bodyweight_reps" })).toBe(true);
    expect(isBodyweightExercise({ exerciseType: "weight_reps" })).toBe(false);
    expect(isBodyweightExercise({})).toBe(false);
    expect(isBodyweightExercise(undefined)).toBe(false);
  });

  it("shows the added weight with a plus and never 0 lb", () => {
    expect(formatSetLoad(0, "lb", true)).toBe("+0 lb");
    expect(formatSetLoad(25, "lb", true)).toBe("+25 lb");
    expect(formatSetLoad(2.5, "kg", true)).toBe("+2.5 kg");
    expect(formatSetLoad(135, "lb", false)).toBe("135 lb");
  });

  it("counts only the added weight in volume", () => {
    const pullUps = session(1, [
      entry("pull-up", [
        [0, 10, true],
        [10, 8, true],
        [10, 5, false],
      ]),
    ]);
    expect(sessionVolume(pullUps, "lb")).toBe(10 * 8);
  });

  it("highlights by reps when the added weight is 0", () => {
    expect(setHighlights(set(0, 9), set(0, 8), true)).toEqual({
      weight: null,
      reps: "green",
    });
    expect(setHighlights(set(0, 10), set(0, 8), true)).toEqual({
      weight: null,
      reps: "purple",
    });
    expect(setHighlights(set(0, 8), set(0, 8), true)).toEqual({
      weight: "yellow",
      reps: "yellow",
    });
    expect(setHighlights(set(0, 7), set(0, 8), true)).toEqual({
      weight: null,
      reps: "yellow",
    });
  });

  it("marks a changed added weight yellow without changing the rep tier", () => {
    expect(setHighlights(set(10, 9), set(5, 8), true)).toEqual({
      weight: "yellow",
      reps: "green",
    });
  });

  it("ignores warmups and empty reps", () => {
    const none = { weight: null, reps: null };
    expect(setHighlights({ ...set(0, 9), type: "warmup" }, set(0, 8), true)).toEqual(none);
    expect(setHighlights(set(0, 0), set(0, 8), true)).toEqual(none);
    expect(setHighlights(set(0, 8), set(0, 0), true)).toEqual(none);
  });

  it("still ignores 0 lb weighted sets", () => {
    expect(setHighlights(set(0, 9), set(0, 8))).toEqual({
      weight: null,
      reps: null,
    });
  });

  const advice = (
    previous: SessionExercise | null,
    beforePrevious: SessionExercise | null,
    targetRepMin = 0,
    bodyweight = true,
  ) =>
    exerciseRecommendation({
      currentEntry: { ...entry("pull-up", []), targetRepMin },
      previousEntry: previous,
      beforePreviousEntry: beforePrevious,
      muscleGroup: "back",
      readiness: null,
      unit: "lb",
      bodyweight,
    });

  it("reaches Ready to progress from reps alone, with no weight to add", () => {
    const previous = entry("pull-up", [
      [0, 9, true],
      [0, 8, true],
    ]);
    const before = entry("pull-up", [
      [0, 8, true],
      [0, 6, true],
    ]);
    const result = advice(previous, before);
    expect(result.title).toBe("Ready to progress");
    expect(result.detail).toBe(
      "All working sets improved over the session before. Aim for more reps today.",
    );
    expect(advice(previous, before, 0, false).title).toBe("Repeat last session");
  });

  it("progresses when every set hits the rep target at 0 added weight", () => {
    const previous = entry("pull-up", [
      [0, 8, true],
      [0, 8, true],
    ]);
    expect(advice(previous, null, 8).title).toBe("Ready to progress");
    expect(advice(previous, null, 10).title).toBe("Repeat last session");
  });

  it("offers no Apply for bodyweight progress and changes no weights", () => {
    const previous = entry("pull-up", [[0, 8, true]]);
    const progress = { action: "progress" as const, title: "t", detail: "d" };
    expect(canApplyRecommendation(progress, previous, true)).toBe(false);
    expect(canApplyRecommendation(progress, previous, false)).toBe(true);
    const current = entry("pull-up", [[0, 0, false]]);
    expect(
      recommendationChanges(current, "progress", previous, "back", true),
    ).toEqual({ updates: [], removeSetId: null });
  });
});

describe("rest timer math", () => {
  // Rest bar item of the LogTracker polish plan: remaining time and -10 / +10 s.
  const START = 1_700_000_000_000;

  it("adjusts by ten seconds, as the captain asked, not fifteen", () => {
    expect(REST_ADJUST_SECONDS).toBe(10);
  });

  it("rounds remaining time up so zero only shows when the rest is over", () => {
    const endsAt = START + 90_000;
    expect(restRemainingSeconds(endsAt, START)).toBe(90);
    expect(restRemainingSeconds(endsAt, START + 400)).toBe(90);
    expect(restRemainingSeconds(endsAt, START + 1_000)).toBe(89);
    expect(restRemainingSeconds(endsAt, START + 89_001)).toBe(1);
    expect(restRemainingSeconds(endsAt, START + 90_000)).toBe(0);
    expect(restRemainingSeconds(endsAt, START + 120_000)).toBe(0);
  });

  it("moves the end 10 seconds later or earlier", () => {
    const endsAt = START + 60_000;
    expect(adjustedRestEnd(endsAt, 10, START)).toBe(START + 70_000);
    expect(adjustedRestEnd(endsAt, -10, START)).toBe(START + 50_000);
  });

  it("ends the rest when -10 leaves no time", () => {
    expect(adjustedRestEnd(START + 10_000, -10, START)).toBeNull();
    expect(adjustedRestEnd(START + 4_000, -10, START)).toBeNull();
    expect(adjustedRestEnd(START + 10_001, -10, START)).toBe(START + 1);
  });
});
