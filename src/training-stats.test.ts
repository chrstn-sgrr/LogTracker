import { describe, expect, it } from "vitest";
import { exerciseSessionRows } from "./progress";
import { createSeedExercises } from "./seed";
import {
  chartMetricsFor,
  chartSeries,
  dayKey,
  monthGrid,
  muscleCredits,
  repMaxes,
  trainingDays,
  weeklyMuscleSets,
  weeksInARow,
} from "./training-stats";
import type { SetEntry, Session } from "./types";

// Intent: the captain's picks for progress views (weekly muscle sets with secondaries,
// rep maxes, readable chart series, training calendar), computed from saved workouts.

const exercises = createSeedExercises();
const BENCH = "guide:bench-press";
const SQUAT = "guide:front-squat";
const PULLUP = "guide:pull-up";

const at = (y: number, m: number, d: number, h = 18) =>
  new Date(y, m - 1, d, h).getTime();

let n = 0;
function set(weight: number, reps: number, extra: Partial<SetEntry> = {}): SetEntry {
  n += 1;
  return { id: `s${n}`, weight, unit: "lb", reps, done: true, type: "working", ...extra };
}

function workout(
  id: string,
  endedAt: number | null,
  lifts: [string, SetEntry[]][],
): Session {
  return {
    id,
    startedAt: (endedAt ?? 0) - 3_600_000,
    endedAt,
    exercises: lifts.map(([exerciseId, sets], i) => ({
      id: `${id}-${i}`,
      exerciseId,
      sets,
      position: i,
    })),
    updatedAt: endedAt ?? 0,
  };
}

// Mon 7 Dec 2026 is the start of the week under test.
const history: Session[] = [
  workout("w1", at(2026, 12, 7), [
    [BENCH, [set(45, 10, { type: "warmup" }), set(135, 8), set(155, 5), set(155, 4, { done: false })]],
    [SQUAT, [set(185, 5), set(185, 5), set(225, 3)]],
  ]),
  workout("w2", at(2026, 12, 9), [[BENCH, [set(145, 10), set(165, 3), set(175, 1)]]]),
  workout("w3", at(2026, 12, 14), [[BENCH, [set(150, 8)]]]),
  workout("open", null, [[BENCH, [set(300, 1)]]]),
];

describe("muscleCredits", () => {
  it("gives the primary group 1 and secondary-only groups half", () => {
    const bench = exercises.find((e) => e.id === BENCH)!;
    expect(bench.primaryMuscle).toBe("Chest");
    expect(Object.fromEntries(muscleCredits(bench))).toEqual({
      chest: 1,
      arms: 0.5,
      shoulders: 0.5,
    });
  });

  it("credits a group once even when the primary and a secondary share it", () => {
    const credits = muscleCredits({
      muscleGroup: "back",
      primaryMuscle: "Lats",
      secondaryMuscles: ["Upper Back", "Biceps", "Cardio"],
    });
    expect(Object.fromEntries(credits)).toEqual({ back: 1, arms: 0.5 });
  });

  it("falls back to the muscle group for a custom exercise", () => {
    expect(Object.fromEntries(muscleCredits({ muscleGroup: "shoulders" }))).toEqual({
      shoulders: 1,
    });
  });
});

describe("weeklyMuscleSets", () => {
  it("counts done non-warmup sets of finished workouts in that week, secondaries at half", () => {
    const sets = weeklyMuscleSets(history, exercises, at(2026, 12, 10));
    // bench: 2 (w1) + 3 (w2) = 5 sets; squat: 3 sets
    expect(sets.chest).toBe(5);
    expect(sets.arms).toBe(2.5);
    expect(sets.shoulders).toBe(2.5);
    expect(sets.legs).toBe(3);
    expect(sets.core).toBe(1.5);
    expect(sets.back).toBe(0);
  });

  it("leaves other weeks and the open workout out", () => {
    const next = weeklyMuscleSets(history, exercises, at(2026, 12, 14));
    expect(next.chest).toBe(1);
    expect(weeklyMuscleSets(history, exercises, at(2026, 11, 30)).chest).toBe(0);
  });
});

describe("repMaxes", () => {
  it("returns the heaviest weight for at least 1, 3, 5, 8 and 10 reps", () => {
    const maxes = repMaxes(BENCH, history, "lb");
    expect(maxes.map((m) => [m.reps, m.weight])).toEqual([
      [1, 175],
      [3, 165],
      [5, 155],
      [8, 150],
      [10, 145],
    ]);
  });

  it("dates each best by the workout that set it, ignoring unticked sets", () => {
    const maxes = repMaxes(BENCH, history, "lb");
    expect(maxes[2].at).toBe(at(2026, 12, 7));
    expect(maxes[3].at).toBe(at(2026, 12, 14));
  });

  it("shows nothing for a target never reached and converts to the display unit", () => {
    const maxes = repMaxes(SQUAT, history, "kg");
    expect(maxes[4].weight).toBeNull();
    expect(maxes[0].weight).toBeCloseTo(225 * 0.45359237, 1);
    expect(repMaxes("guide:none", history, "lb").every((m) => m.weight === null)).toBe(true);
  });
});

describe("chartSeries", () => {
  const rows = exerciseSessionRows(BENCH, [...history].reverse(), "lb");

  it("builds oldest-first points for each metric", () => {
    expect(chartSeries(rows, "heaviest", "lb").map((p) => p.value)).toEqual([155, 175, 150]);
    expect(chartSeries(rows, "volume", "lb").map((p) => p.value)).toEqual([
      135 * 8 + 155 * 5,
      145 * 10 + 165 * 3 + 175,
      150 * 8,
    ]);
    const oneRm = chartSeries(rows, "oneRepMax", "lb");
    // Points sit at the time each workout started; the fixture sessions run one hour.
    const HOUR = 3_600_000;
    expect(oneRm.map((p) => p.at)).toEqual([
      at(2026, 12, 7) - HOUR,
      at(2026, 12, 9) - HOUR,
      at(2026, 12, 14) - HOUR,
    ]);
    expect(oneRm[0].value).toBeCloseTo(155 * (1 + 5 / 30), 5);
  });

  it("offers rep metrics for bodyweight exercises", () => {
    expect(chartMetricsFor(true)).toEqual(["bestReps", "totalReps"]);
    const pull = [
      workout("p1", at(2026, 12, 8), [[PULLUP, [set(0, 8), set(0, 6)]]]),
      workout("p0", at(2026, 12, 1), [[PULLUP, [set(0, 5), set(0, 5)]]]),
    ];
    const pullRows = exerciseSessionRows(PULLUP, pull, "lb", true);
    expect(chartSeries(pullRows, "bestReps", "lb").map((p) => p.value)).toEqual([5, 8]);
    expect(chartSeries(pullRows, "totalReps", "lb").map((p) => p.value)).toEqual([10, 14]);
  });
});

describe("training calendar", () => {
  it("marks a day once per workout and skips workouts with no done set", () => {
    const empty = workout("e", at(2026, 12, 11), [[BENCH, [set(100, 5, { done: false })]]]);
    const days = trainingDays([...history, empty]);
    expect(days.get("2026-12-07")).toBe(1);
    expect(days.has("2026-12-11")).toBe(false);
  });

  it("counts consecutive weeks with a workout, ending this week", () => {
    expect(weeksInARow(history, at(2026, 12, 15))).toBe(2);
  });

  it("keeps last week's run while this week has no workout yet", () => {
    expect(weeksInARow(history, at(2026, 12, 21))).toBe(2);
  });

  it("breaks after a full empty week", () => {
    expect(weeksInARow(history, at(2026, 12, 28))).toBe(0);
  });

  it("lays December 2026 out Monday first with workout days marked", () => {
    const grid = monthGrid(2026, 11, trainingDays(history));
    expect(grid[0].map((c) => c.key)).toEqual([
      "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06",
    ]);
    expect(grid[0][0].inMonth).toBe(false);
    expect(grid[1][0]).toMatchObject({ key: "2026-12-07", workouts: 1, inMonth: true });
    expect(grid.flat().find((c) => c.key === dayKey(at(2026, 12, 14)))?.workouts).toBe(1);
    expect(grid.length).toBe(5);
  });
});
