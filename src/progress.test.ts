import { describe, expect, it } from "vitest";
import {
  computeRecords,
  estimatedOneRepMax,
  exerciseSessionRows,
  formatDuration,
  groupSessionsByWeek,
  nextRoutineDay,
  recordSummary,
  sessionRecordBadges,
  splitRowsByBrand,
  startOfWeek,
  weekHeading,
  workoutsThisWeek,
} from "./progress";
import type { Folder, Session, SetEntry, TemplateWorkout } from "./types";

// Local-time helpers: the week rules read the device's calendar.
const at = (y: number, m: number, d: number, h = 18, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

let n = 0;
function set(
  weight: number,
  reps: number,
  extra: Partial<SetEntry> = {},
): SetEntry {
  n += 1;
  return {
    id: `set-${n}`,
    weight,
    unit: "lb",
    reps,
    done: true,
    type: "working",
    ...extra,
  };
}

function session(
  id: string,
  endedAt: number | null,
  sets: SetEntry[],
  extra: Partial<Session> = {},
  exerciseId = "bench",
  brand?: string,
): Session {
  return {
    id,
    startedAt: (endedAt ?? at(2026, 12, 1)) - 3_600_000,
    endedAt,
    exercises: [
      { id: `${id}-e`, exerciseId, machineBrand: brand, sets, position: 0 },
    ],
    updatedAt: endedAt ?? 0,
    ...extra,
  };
}

describe("estimatedOneRepMax", () => {
  it("applies Epley: weight x (1 + reps / 30)", () => {
    expect(estimatedOneRepMax(200, 6)).toBeCloseTo(240, 6);
    expect(estimatedOneRepMax(135, 10)).toBeCloseTo(180, 6);
    expect(estimatedOneRepMax(100, 3)).toBeCloseTo(110, 6);
  });

  it("is zero without weight or reps", () => {
    expect(estimatedOneRepMax(0, 8)).toBe(0);
    expect(estimatedOneRepMax(185, 0)).toBe(0);
  });
});

describe("computeRecords", () => {
  const history = [
    session("a", at(2026, 12, 1), [
      set(45, 10, { type: "warmup" }),
      set(185, 5),
      set(185, 6),
      set(205, 3),
    ]),
    session("b", at(2026, 12, 8), [
      set(225, 1, { type: "warmup" }),
      set(195, 5),
      set(195, 4, { done: false }),
    ]),
  ];

  it("finds heaviest weight, best estimated 1RM and reps at each weight", () => {
    const records = computeRecords(history).get("bench")!;
    expect(records.heaviest).toBe(205);
    // 185 x 6 = 222, 195 x 5 = 227.5, 205 x 3 = 225.5
    expect(records.bestOneRepMax).toBeCloseTo(227.5, 6);
    expect(records.repsAtWeight.get(1850)).toBe(6);
    expect(records.repsAtWeight.get(1950)).toBe(5);
  });

  it("ignores warmups and sets that were not done", () => {
    const records = computeRecords(history).get("bench")!;
    expect(records.heaviest).not.toBe(225);
    expect(records.repsAtWeight.has(2250)).toBe(false);
    expect(records.repsAtWeight.get(1950)).toBe(5);
  });

  it("summarises in the display unit", () => {
    const summary = recordSummary(computeRecords(history).get("bench"), "kg")!;
    expect(summary.heaviest).toBeCloseTo(205 / 2.2046226218, 4);
    expect(summary.mostReps).toEqual({
      reps: 6,
      weight: expect.closeTo(185 / 2.2046226218, 4),
    });
  });

  it("has no summary for an exercise never done", () => {
    expect(recordSummary(computeRecords(history).get("squat"), "lb")).toBeNull();
  });
});

describe("sessionRecordBadges", () => {
  const earlier = session("old", at(2026, 12, 1), [set(185, 5), set(185, 6)]);

  it("badges a heavier set, more reps at a weight and a better 1RM", () => {
    const today = session("new", at(2026, 12, 8), [
      set(185, 7), // more reps at 185; 1RM 228.2 beats 222
      set(195, 3), // heavier than 185; 1RM 214.5 does not beat
    ]);
    const badges = sessionRecordBadges(today, [today, earlier]);
    const [first, second] = today.exercises[0].sets;
    expect(badges.get(first.id)).toEqual(["reps", "oneRepMax"]);
    expect(badges.get(second.id)).toEqual(["weight"]);
  });

  it("does not badge a set that only equals an earlier mark", () => {
    const today = session("new", at(2026, 12, 8), [set(185, 6)]);
    expect(sessionRecordBadges(today, [today, earlier]).size).toBe(0);
  });

  it("badges a record once per session, on the set that first reached it", () => {
    const today = session("new", at(2026, 12, 8), [set(195, 3), set(195, 3)]);
    const badges = sessionRecordBadges(today, [today, earlier]);
    expect([...badges.keys()]).toEqual([today.exercises[0].sets[0].id]);
  });

  it("never badges the first time an exercise is logged", () => {
    const first = session("first", at(2026, 12, 1), [set(135, 10)]);
    expect(sessionRecordBadges(first, [first]).size).toBe(0);
  });

  it("never badges warmups or sets not done", () => {
    const today = session("new", at(2026, 12, 8), [
      set(300, 5, { type: "warmup" }),
      set(300, 5, { done: false }),
    ]);
    expect(sessionRecordBadges(today, [today, earlier]).size).toBe(0);
  });

  it("compares a kg set against pounds", () => {
    const today = session("new", at(2026, 12, 8), [
      set(90, 5, { unit: "kg" }), // 198.4 lb beats 185 lb
    ]);
    const badges = sessionRecordBadges(today, [today, earlier]);
    expect(badges.get(today.exercises[0].sets[0].id)).toContain("weight");
  });

  it("ignores later sessions and open workouts as marks to beat", () => {
    const later = session("later", at(2026, 12, 15), [set(300, 5)]);
    const open = session("open", null, [set(400, 5)]);
    const today = session("new", at(2026, 12, 8), [set(190, 5)]);
    const badges = sessionRecordBadges(today, [later, open, today, earlier]);
    expect(badges.get(today.exercises[0].sets[0].id)).toContain("weight");
  });
});

describe("exerciseSessionRows", () => {
  const sessions = [
    session("c", at(2026, 12, 15), [set(100, 8)], {}, "bench", "Hammer Strength"),
    session("b", at(2026, 12, 8), [set(135, 5, { type: "warmup" }), set(205, 5)]),
    session("open", null, [set(500, 5)]),
    session("a", at(2026, 12, 1), [set(185, 6), set(195, 5)]),
    session("other", at(2026, 11, 24), [set(95, 5)], {}, "squat"),
  ];

  it("lists sessions by the time they started even when saved out of order", () => {
    const late = session("late", at(2026, 12, 20, 12), [set(100, 5)], {
      startedAt: at(2026, 12, 20, 9),
    });
    const early = session("early", at(2026, 12, 20, 10), [set(100, 5)], {
      startedAt: at(2026, 12, 20, 9, 30),
    });
    const rows = exerciseSessionRows("bench", [late, early], "lb");
    expect(rows.map((r) => r.sessionId)).toEqual(["early", "late"]);
    expect(rows[0].at).toBe(at(2026, 12, 20, 9, 30));
  });

  it("lists finished sessions of the exercise, newest first, without warmups", () => {
    const rows = exerciseSessionRows("bench", sessions, "lb");
    expect(rows.map((r) => r.sessionId)).toEqual(["c", "b", "a"]);
    expect(rows[1].sets.map((s) => s.weight)).toEqual([205]);
  });

  it("picks the best set by estimated 1RM", () => {
    const [, , a] = exerciseSessionRows("bench", sessions, "lb");
    // 185 x 6 = 222, 195 x 5 = 227.5
    expect(a.bestSet?.weight).toBe(195);
    expect(a.oneRepMax).toBeCloseTo(227.5, 6);
  });

  it("splits by machine brand, newest brand first, brand-insensitively", () => {
    const groups = splitRowsByBrand(
      exerciseSessionRows("bench", sessions, "lb"),
    );
    expect(groups.map((g) => [g.brand, g.rows.length])).toEqual([
      ["Hammer Strength", 1],
      ["", 2],
    ]);
    const mixed = splitRowsByBrand([
      ...exerciseSessionRows("bench", [
        session("x", at(2026, 12, 2), [set(100, 5)], {}, "bench", " hammer  strength"),
      ], "lb"),
      ...exerciseSessionRows("bench", [sessions[0]], "lb"),
    ]);
    expect(mixed).toHaveLength(1);
  });
});

describe("week grouping", () => {
  // 2026-12-23 is a Wednesday; its week starts Monday 2026-12-21.
  const now = at(2026, 12, 23, 12);

  it("starts the week on Monday", () => {
    expect(startOfWeek(now)).toBe(at(2026, 12, 21, 0));
    expect(startOfWeek(at(2026, 12, 27, 23, 59))).toBe(at(2026, 12, 21, 0));
    expect(startOfWeek(at(2026, 12, 28, 0, 1))).toBe(at(2026, 12, 28, 0));
  });

  it("groups finished sessions by week, newest first, skipping open workouts", () => {
    const sessions = [
      session("open", null, [set(100, 5)]),
      session("s1", at(2026, 12, 21, 6), [set(100, 5)]), // Monday morning
      session("s2", at(2026, 12, 20, 22), [set(100, 5)]), // Sunday night, week before
      session("s3", at(2026, 12, 15), [set(100, 5)]),
      session("s4", at(2026, 12, 14, 7), [set(100, 5)]), // that week's Monday
      session("s5", at(2026, 12, 2), [set(100, 5)]),
    ];
    const groups = groupSessionsByWeek(sessions);
    expect(groups.map((g) => g.sessions.map((s) => s.id))).toEqual([
      ["s1"],
      ["s2", "s3", "s4"],
      ["s5"],
    ]);
  });

  // Polish "start-time": History showed 10:41 AM for a workout started at 9:30 AM.
  it("orders and groups by start time, not finish time", () => {
    // Started Sunday night and finished Monday morning, so it belongs to the earlier week.
    const overnight = session("night", at(2026, 12, 21, 1), [set(100, 5)], {
      startedAt: at(2026, 12, 20, 23),
    });
    const monday = session("mon", at(2026, 12, 21, 10, 41), [set(100, 5)], {
      startedAt: at(2026, 12, 21, 9, 30),
    });
    const groups = groupSessionsByWeek([overnight, monday]);
    expect(groups.map((g) => g.sessions.map((s) => s.id))).toEqual([["mon"], ["night"]]);
  });

  it("labels this week, last week and older weeks", () => {
    expect(weekHeading(at(2026, 12, 21, 0), now)).toBe("This week");
    expect(weekHeading(at(2026, 12, 14, 0), now)).toBe("Last week");
    expect(weekHeading(at(2026, 12, 7, 0), now)).toBe("Dec 7 – 13");
    expect(weekHeading(at(2026, 11, 30, 0), now)).toBe("Nov 30 – Dec 6");
  });

  it("counts this week's finished workouts", () => {
    const sessions = [
      session("open", null, []),
      session("a", at(2026, 12, 22), [set(100, 5)]),
      session("b", at(2026, 12, 21, 6), [set(100, 5)]),
      session("c", at(2026, 12, 20, 22), [set(100, 5)]),
    ];
    expect(workoutsThisWeek(sessions, now)).toBe(2);
  });
});

describe("formatDuration", () => {
  it("reads minutes under an hour and hours after", () => {
    expect(formatDuration(52 * 60_000 + 20_000)).toBe("52 min");
    expect(formatDuration(65 * 60_000)).toBe("1 h 05 min");
    expect(formatDuration(0)).toBe("0 min");
  });
});

describe("nextRoutineDay", () => {
  const folders: Folder[] = [
    { id: "f1", name: "Upper / Lower", createdAt: 1, updatedAt: 1 },
    { id: "f2", name: "Arms", createdAt: 2, updatedAt: 2 },
  ];
  const day = (id: string, folderId: string, name: string): TemplateWorkout => ({
    id,
    name,
    folderId,
    exercises: [],
    createdAt: 1,
    updatedAt: 1,
    position: 0,
  });
  const templates = [
    day("ua", "f1", "Upper A"),
    day("la", "f1", "Lower A"),
    day("ub", "f1", "Upper B"),
    day("arms", "f2", "Arm day"),
  ];
  const done = (id: string, templateId: string | undefined, endedAt: number) =>
    session(id, endedAt, [set(100, 5)], { templateId });

  it("starts at the first day of the first routine before anything is done", () => {
    expect(nextRoutineDay([], folders, templates)?.template.id).toBe("ua");
  });

  it("returns the day after the last one done", () => {
    const sessions = [
      done("s2", "la", at(2026, 12, 22)),
      done("s1", "ua", at(2026, 12, 20)),
    ];
    const next = nextRoutineDay(sessions, folders, templates)!;
    expect(next.template.id).toBe("ub");
    expect(next.folder.name).toBe("Upper / Lower");
  });

  it("wraps to the first day after the last", () => {
    const sessions = [done("s1", "ub", at(2026, 12, 22))];
    expect(nextRoutineDay(sessions, folders, templates)?.template.id).toBe("ua");
  });

  it("stays in the routine of the last day done", () => {
    const sessions = [done("s1", "arms", at(2026, 12, 22))];
    expect(nextRoutineDay(sessions, folders, templates)?.template.id).toBe("arms");
  });

  it("ignores free-form workouts and open ones", () => {
    const sessions = [
      done("free", undefined, at(2026, 12, 23)),
      session("open", null, [], { templateId: "ub" }),
      done("s1", "ua", at(2026, 12, 20)),
    ];
    expect(nextRoutineDay(sessions, folders, templates)?.template.id).toBe("la");
  });

  it("falls back to the first day when the last day done was deleted", () => {
    const sessions = [done("s1", "gone", at(2026, 12, 22))];
    expect(nextRoutineDay(sessions, folders, templates)?.template.id).toBe("ua");
  });

  it("is null with no routine days", () => {
    expect(nextRoutineDay([], folders, [])).toBeNull();
    expect(nextRoutineDay([], [], templates)).toBeNull();
  });
});
