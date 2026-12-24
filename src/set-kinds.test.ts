// Intent: LOGT-25 additions "timed" - duration, distance and assisted exercises store
// seconds, metres or assistance, and less assistance is progress.
import { describe, expect, it } from "vitest";
import {
  canApplyRecommendation,
  exerciseRecommendation,
  formatSetSummary,
  hasLoggedSets,
  kindHighlights,
  recommendationChanges,
} from "./domain";
import {
  formatKindMetric,
  kindRecordStats,
  kindSeries,
  kindSessionRows,
} from "./kind-progress";
import { formatDistance, formatSeconds, parseMetres, parseSeconds, setKindOf } from "./set-kinds";
import type { Session, SessionExercise, SetEntry } from "./types";

let n = 0;
function set(extra: Partial<SetEntry>): SetEntry {
  n += 1;
  return { id: `s${n}`, weight: 0, unit: "lb", reps: 0, done: true, type: "working", ...extra };
}

function entry(sets: SetEntry[], extra: Partial<SessionExercise> = {}): SessionExercise {
  n += 1;
  return { id: `e${n}`, exerciseId: "x", sets, position: 0, ...extra };
}

describe("set kinds from the guide's exercise types", () => {
  it("reads each guide type and defaults to weight and reps", () => {
    expect(setKindOf(undefined)).toBe("weight_reps");
    expect(setKindOf({})).toBe("weight_reps");
    expect(setKindOf({ exerciseType: "assisted_bodyweight" })).toBe("assisted_bodyweight");
    expect(setKindOf({ exerciseType: "duration" })).toBe("duration");
    expect(setKindOf({ exerciseType: "distance_duration" })).toBe("distance_duration");
  });
});

describe("typed time and distance", () => {
  it("reads seconds and minutes:seconds, and rejects other text", () => {
    expect(parseSeconds("90")).toBe(90);
    expect(parseSeconds("1:30")).toBe(90);
    expect(parseSeconds("12:05")).toBe(725);
    expect(parseSeconds("")).toBe(0);
    expect(parseSeconds("1:75")).toBeNull();
    expect(parseSeconds("1:2:3")).toBeNull();
  });

  it("writes seconds as m:ss, with hours from an hour on", () => {
    expect(formatSeconds(45)).toBe("0:45");
    expect(formatSeconds(90)).toBe("1:30");
    expect(formatSeconds(3725)).toBe("1:02:05");
  });

  it("writes metres under a kilometre and kilometres from there", () => {
    expect(formatDistance(800)).toBe("800 m");
    expect(formatDistance(5000)).toBe("5 km");
    expect(formatDistance(5250)).toBe("5.25 km");
    expect(parseMetres("1,5")).toBe(2);
    expect(parseMetres("abc")).toBeNull();
  });
});

describe("one set as text", () => {
  it("shows each kind the way it is logged", () => {
    expect(formatSetSummary(set({ weight: 135, reps: 8 }), "weight_reps")).toBe("135 lb × 8");
    expect(formatSetSummary(set({ weight: 10, reps: 6 }), "bodyweight_reps")).toBe("+10 lb × 6");
    expect(formatSetSummary(set({ assistance: 40, reps: 8 }), "assisted_bodyweight")).toBe(
      "40 lb assist × 8",
    );
    expect(formatSetSummary(set({ assistance: 0, reps: 3 }), "assisted_bodyweight")).toBe(
      "Unassisted × 3",
    );
    expect(formatSetSummary(set({ seconds: 90 }), "duration")).toBe("1:30");
    expect(formatSetSummary(set({ distanceM: 5000, seconds: 1710 }), "distance_duration")).toBe(
      "5 km in 28:30",
    );
    expect(formatSetSummary(set({ distanceM: 400 }), "distance_duration")).toBe("400 m");
  });
});

describe("a typed time or distance counts as a logged set", () => {
  it("keeps the remove warning for a card that only has seconds", () => {
    expect(hasLoggedSets({ sets: [set({ seconds: 30, done: false })] })).toBe(true);
    expect(hasLoggedSets({ sets: [set({ distanceM: 100, done: false })] })).toBe(true);
    expect(hasLoggedSets({ sets: [set({ done: false })] })).toBe(false);
  });
});

describe("highlights by kind", () => {
  it("assisted: less assistance and more reps are progress, more assistance is not", () => {
    const prev = set({ assistance: 40, reps: 6 });
    expect(kindHighlights(set({ assistance: 35, reps: 6 }), prev, "assisted_bodyweight")).toEqual({
      weight: "green",
      reps: null,
    });
    expect(kindHighlights(set({ assistance: 40, reps: 8 }), prev, "assisted_bodyweight")).toEqual({
      weight: null,
      reps: "purple",
    });
    expect(kindHighlights(set({ assistance: 50, reps: 6 }), prev, "assisted_bodyweight")).toEqual({
      weight: "yellow",
      reps: null,
    });
    expect(kindHighlights(set({ assistance: 40, reps: 6 }), prev, "assisted_bodyweight")).toEqual({
      weight: "yellow",
      reps: "yellow",
    });
  });

  it("assisted: converts last time's assistance to this set's unit", () => {
    const prev = set({ assistance: 20 * 2.2046226218, unit: "lb", reps: 5 });
    const same = set({ assistance: 20, unit: "kg", reps: 5 });
    expect(kindHighlights(same, prev, "assisted_bodyweight").weight).toBe("yellow");
    const less = set({ assistance: 17.5, unit: "kg", reps: 5 });
    expect(kindHighlights(less, prev, "assisted_bodyweight").weight).toBe("green");
  });

  it("duration: a longer hold is green, 10% longer is purple, shorter is yellow", () => {
    const prev = set({ seconds: 60 });
    expect(kindHighlights(set({ seconds: 63 }), prev, "duration").weight).toBe("green");
    expect(kindHighlights(set({ seconds: 66 }), prev, "duration").weight).toBe("purple");
    expect(kindHighlights(set({ seconds: 55 }), prev, "duration").weight).toBe("yellow");
    expect(kindHighlights(set({ seconds: 0 }), prev, "duration")).toEqual({
      weight: null,
      reps: null,
    });
  });

  it("distance: further is progress, and so is the same distance in less time", () => {
    const prev = set({ distanceM: 5000, seconds: 1800 });
    expect(kindHighlights(set({ distanceM: 5200, seconds: 1800 }), prev, "distance_duration")).toEqual({
      weight: "green",
      reps: null,
    });
    expect(kindHighlights(set({ distanceM: 5000, seconds: 1700 }), prev, "distance_duration")).toEqual({
      weight: "yellow",
      reps: "green",
    });
    expect(kindHighlights(set({ distanceM: 5000, seconds: 1500 }), prev, "distance_duration").reps).toBe(
      "purple",
    );
  });

  it("distance: a longer time over a longer distance is not a regression", () => {
    const prev = set({ distanceM: 5000, seconds: 1800 });
    const longer = set({ distanceM: 6000, seconds: 2200 });
    expect(kindHighlights(longer, prev, "distance_duration")).toEqual({
      weight: "purple",
      reps: null,
    });
  });

  it("never colors a warmup", () => {
    expect(
      kindHighlights(set({ seconds: 90, type: "warmup" }), set({ seconds: 60 }), "duration"),
    ).toEqual({ weight: null, reps: null });
  });
});

const advice = (
  kind: "assisted_bodyweight" | "duration" | "distance_duration",
  previousSets: SetEntry[],
  extra: Partial<SessionExercise> = {},
) =>
  exerciseRecommendation({
    currentEntry: entry([set({ done: false })], extra),
    previousEntry: entry(previousSets, extra),
    beforePreviousEntry: null,
    muscleGroup: "back",
    readiness: null,
    unit: "lb",
    kind,
  });

describe("advice by kind", () => {
  it("assisted: once every set reaches the top of the range, use less assistance", () => {
    const rec = advice(
      "assisted_bodyweight",
      [set({ assistance: 40, reps: 8 }), set({ assistance: 40, reps: 8 })],
      { targetRepMin: 6, targetRepMax: 8 },
    );
    expect(rec.action).toBe("progress");
    expect(rec.detail).toContain("Use 5 lb less assistance today.");
  });

  it("assisted: holds steady until every set reaches the top of the range", () => {
    const rec = advice(
      "assisted_bodyweight",
      [set({ assistance: 40, reps: 8 }), set({ assistance: 40, reps: 6 })],
      { targetRepMin: 6, targetRepMax: 8 },
    );
    expect(rec.action).toBe("maintain");
  });

  it("duration: finished sets ask for a longer hold and name the longest one", () => {
    const rec = advice("duration", [set({ seconds: 45 }), set({ seconds: 60 })]);
    expect(rec).toMatchObject({ action: "progress", title: "Ready to progress" });
    expect(rec.detail).toContain("1:00");
  });

  it("duration: an unfinished set last time means repeat it", () => {
    const rec = advice("duration", [set({ seconds: 45 }), set({ seconds: 30, done: false })]);
    expect(rec.action).toBe("maintain");
  });

  it("distance: names the farthest set", () => {
    const rec = advice("distance_duration", [set({ distanceM: 5000, seconds: 1800 })]);
    expect(rec.action).toBe("progress");
    expect(rec.detail).toContain("5 km");
  });
});

describe("applying advice by kind", () => {
  it("assisted progress lowers last time's assistance, never below zero", () => {
    const previous = entry([set({ assistance: 40, reps: 8 }), set({ assistance: 3, reps: 8 })]);
    const current = entry([set({ done: false }), set({ done: false })]);
    const { updates } = recommendationChanges(
      current,
      "progress",
      previous,
      "back",
      false,
      "assisted_bodyweight",
    );
    expect(updates.map((u) => u.patch)).toEqual([{ assistance: 35 }, { assistance: 0 }]);
  });

  it("assisted maintain copies assistance and unit from last time", () => {
    const previous = entry([set({ assistance: 20, unit: "kg", reps: 8 })]);
    const { updates } = recommendationChanges(
      entry([set({ done: false })]),
      "maintain",
      previous,
      "back",
      false,
      "assisted_bodyweight",
    );
    expect(updates[0].patch).toEqual({ assistance: 20, unit: "kg" });
  });

  it("assisted easing off adds help, rounded to a plate", () => {
    const previous = entry([set({ assistance: 40, reps: 8 }), set({ assistance: 40, reps: 8 })]);
    const current = entry([set({ done: false }), set({ done: false })]);
    const result = recommendationChanges(
      current,
      "reduce",
      previous,
      "back",
      false,
      "assisted_bodyweight",
    );
    expect(result.updates.map((u) => u.patch)).toEqual([{ assistance: 45 }, { assistance: 45 }]);
    expect(result.removeSetId).toBe(current.sets[1].id);
  });

  it("timed sets have no load to change; only easing off drops a set", () => {
    const previous = entry([set({ seconds: 45 }), set({ seconds: 45 })]);
    const current = entry([set({ done: false }), set({ done: false })]);
    expect(recommendationChanges(current, "progress", previous, "core", false, "duration")).toEqual({
      updates: [],
      removeSetId: null,
    });
    expect(
      recommendationChanges(current, "reduce", previous, "core", false, "duration").removeSetId,
    ).toBe(current.sets[1].id);
  });

  it("offers Apply for assisted progress only while there is assistance to remove", () => {
    const progress = { action: "progress" as const, title: "", detail: "" };
    const assisted = entry([set({ assistance: 20, reps: 8 })]);
    const graduated = entry([set({ assistance: 0, reps: 8 })]);
    expect(canApplyRecommendation(progress, assisted, false, "assisted_bodyweight")).toBe(true);
    expect(canApplyRecommendation(progress, graduated, false, "assisted_bodyweight")).toBe(false);
    expect(canApplyRecommendation(progress, assisted, false, "duration")).toBe(false);
    expect(
      canApplyRecommendation({ action: "reduce", title: "", detail: "" }, null, false, "duration"),
    ).toBe(true);
  });
});

function finished(id: string, endedAt: number, sets: SetEntry[]): Session {
  return {
    id,
    startedAt: endedAt - 3_600_000,
    endedAt,
    updatedAt: endedAt,
    exercises: [entry(sets)],
  };
}

describe("history of timed, distance and assisted exercises", () => {
  const sessions = [
    finished("late", 3_000_000_000, [
      set({ seconds: 70 }),
      set({ seconds: 50 }),
      set({ seconds: 20, done: false }),
      set({ seconds: 30, type: "warmup" }),
    ]),
    finished("early", 1_000_000_000, [set({ seconds: 45 })]),
  ];

  it("lists only done working sets with a value, newest first", () => {
    const rows = kindSessionRows("x", sessions, "duration");
    expect(rows.map((r) => r.sessionId)).toEqual(["late", "early"]);
    expect(rows[0].sets.map((s) => s.seconds)).toEqual([70, 50]);
  });

  it("charts the longest hold and total time, oldest first", () => {
    const rows = kindSessionRows("x", sessions, "duration");
    expect(kindSeries(rows, "longest", "lb").map((p) => p.value)).toEqual([45, 70]);
    expect(kindSeries(rows, "totalTime", "lb").map((p) => p.value)).toEqual([45, 120]);
  });

  it("states the best marks", () => {
    const rows = kindSessionRows("x", sessions, "duration");
    expect(kindRecordStats("duration", rows, "lb")).toEqual([{ label: "Longest", value: "1:10" }]);
  });

  it("assisted: least assistance counts zero as a real value and converts units", () => {
    const rows = kindSessionRows(
      "x",
      [
        finished("a", 2_000_000_000, [set({ assistance: 0, reps: 3 })]),
        finished("b", 1_000_000_000, [set({ assistance: 20, unit: "kg", reps: 5 })]),
      ],
      "assisted_bodyweight",
    );
    expect(kindSeries(rows, "leastAssistance", "lb").map((p) => Math.round(p.value))).toEqual([
      44, 0,
    ]);
    expect(kindRecordStats("assisted_bodyweight", rows, "lb")).toEqual([
      { label: "Least assistance", value: "Unassisted" },
      { label: "Most reps", value: "5 reps" },
    ]);
    expect(formatKindMetric("leastAssistance", 0, "lb")).toBe("Unassisted");
  });

  it("distance: farthest and longest across sessions", () => {
    const rows = kindSessionRows(
      "x",
      [finished("a", 2_000_000_000, [set({ distanceM: 5200, seconds: 1750 })]),
       finished("b", 1_000_000_000, [set({ distanceM: 3000, seconds: 1200 })])],
      "distance_duration",
    );
    expect(kindRecordStats("distance_duration", rows, "lb")).toEqual([
      { label: "Farthest", value: "5.2 km" },
      { label: "Longest", value: "29:10" },
    ]);
  });
});
