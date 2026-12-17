import { describe, expect, it } from "vitest";
import {
  REST_OPTIONS,
  chartPoints,
  convertWeight,
  formatRestDuration,
  formatWeight,
  lastPerformanceFor,
  normalizeBrand,
  sessionVolume,
} from "./domain";
import type { Session, SessionExercise, Unit } from "./types";

function session(startedAt: number, entries: SessionExercise[]): Session {
  return { id: `s${startedAt}`, startedAt, endedAt: null, exercises: entries };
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

describe("formatWeight", () => {
  it("drops trailing .0", () => {
    expect(formatWeight(100.0, "lb")).toBe("100 lb");
  });

  it("keeps one decimal when needed", () => {
    expect(formatWeight(102.25, "lb")).toBe("102.3 lb");
  });
});
