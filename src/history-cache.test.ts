// Intent: the memoized history index and record fold (LOGT-30, "fast-history")
// must answer what a fresh scan of the same sessions answers, including after
// the history changes under them.
import { describe, expect, it } from "vitest";
import { lastPerformanceFor } from "./domain";
import { sessionRecordBadges } from "./progress";
import type { Session, SessionExercise } from "./types";

const BENCH = "guide:bench-press";

function setOf(id: string, weight: number, reps: number) {
  return { id, weight, unit: "lb" as const, reps, done: true, type: "working" as const };
}

function finished(id: string, startedAt: number, exercise: SessionExercise): Session {
  return {
    id,
    startedAt,
    endedAt: startedAt + 3_600_000,
    exercises: [exercise],
    updatedAt: startedAt,
  };
}

function benchEntry(id: string, sets: ReturnType<typeof setOf>[]): SessionExercise {
  return { id, exerciseId: BENCH, sets, position: 0 };
}

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 1, 9);

describe("last time after the history changes", () => {
  it("answers from a workout saved after an earlier lookup", () => {
    const older = finished("w1", T0, benchEntry("e1", [setOf("s1", 100, 8)]));
    const before = [older];
    expect(lastPerformanceFor(BENCH, before)?.sets[0].weight).toBe(100);

    const newer = finished("w2", T0 + DAY, benchEntry("e2", [setOf("s2", 120, 8)]));
    const after = [newer, older];
    expect(lastPerformanceFor(BENCH, after)?.sets[0].weight).toBe(120);
    expect(lastPerformanceFor(BENCH, after, T0 + DAY)?.sets[0].weight).toBe(100);
  });
});

describe("record badges after the finished history changes", () => {
  it("drops a record once an earlier finished workout beats it", () => {
    const open: Session = {
      id: "open",
      startedAt: T0 + 2 * DAY,
      endedAt: null,
      exercises: [benchEntry("eo", [setOf("so", 155, 5)])],
      updatedAt: T0,
    };
    const lighter = finished("h1", T0, benchEntry("eh1", [setOf("sh1", 135, 5)]));
    const first = sessionRecordBadges(open, [open, lighter]);
    expect(first.get("so")).toContain("weight");

    const heavier = finished("h2", T0 + DAY, benchEntry("eh2", [setOf("sh2", 185, 5)]));
    const second = sessionRecordBadges(open, [open, heavier, lighter]);
    expect(second.get("so") ?? []).not.toContain("weight");
  });
});
