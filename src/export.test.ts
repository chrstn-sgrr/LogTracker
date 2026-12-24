import { describe, expect, it } from "vitest";
import { backupReminderDue } from "./export-reminder";
import { CSV_HEADER, buildHistoryCsv, csvFileName } from "./export-csv";
import { createVersionedStorage } from "./persistence";
import type { KeyValueStorage } from "./persistence";
import { workoutShareText } from "./share-text";
import { createAppStore } from "./store";
import type { Exercise, Session } from "./types";

// Captain's portability choices (LOGT-25 question 8): CSV with one row per
// set, a 14-day backup reminder, and a finished workout shared as text.

/** An independent RFC 4180 reader, so the test does not trust the writer's own quoting. */
function parseCsv(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (quoted) {
      if (c === '"' && body[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\r" && body[i + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function memoryStorage(): KeyValueStorage {
  const entries = new Map<string, string>();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => {
      entries.set(key, value);
    },
    removeItem: (key) => {
      entries.delete(key);
    },
  };
}

/** Logs two workouts through the real store: a routine day with a comma-and-quote exercise name, then a free workout. */
function loggedStore() {
  const store = createAppStore(createVersionedStorage(memoryStorage()));
  const s = store.getState();
  s.addCustomExercise('Farmer "Carry", heavy', "core");
  const custom = store.getState().exercises.at(-1)!;
  const folderId = s.addFolder("Strength");
  const dayId = s.addTemplateWorkout(folderId, "Day A, heavy");
  s.addExerciseToTemplate(dayId, custom.id);
  const first = s.startSessionFromTemplate(dayId);
  const entry = store.getState().sessions[0].exercises[0];
  s.updateSet(first, entry.id, entry.sets[0].id, { weight: 62.5, unit: "kg", reps: 12, done: true });
  s.finishSession(first);
  return { store, custom };
}

describe("history CSV", () => {
  it("writes the captain's eight columns in order", () => {
    expect(CSV_HEADER.join(",")).toBe(
      "date,day,exercise,set type,weight,unit,reps,seconds",
    );
  });

  it("round-trips logged sets, quoting names with commas and quotes", () => {
    const { store, custom } = loggedStore();
    const { sessions, exercises } = store.getState();
    const rows = parseCsv(buildHistoryCsv(sessions, exercises));
    const day = new Date(sessions[0].startedAt);
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;

    expect(rows[0]).toEqual([...CSV_HEADER]);
    expect(rows.slice(1)).toEqual([
      [date, "Day A, heavy", custom.name, "working", "62.5", "kg", "12", ""],
    ]);
    expect(custom.name).toBe('Farmer "Carry", heavy');
  });

  it("skips undone sets, unfinished workouts and deleted workouts, oldest first", () => {
    const exercises = [{ id: "bench", name: "Bench Press" }] as Exercise[];
    const set = (id: string, done: boolean, type?: "warmup") => ({
      id, weight: 100, unit: "lb" as const, reps: 5, done, ...(type ? { type } : {}),
    });
    const session = (id: string, startedAt: number, endedAt: number | null, extra = {}): Session => ({
      id, startedAt, endedAt, updatedAt: startedAt,
      exercises: [{ id: `e-${id}`, exerciseId: "bench", position: 0, sets: [set(`s1-${id}`, true, "warmup"), set(`s2-${id}`, false)] }],
      ...extra,
    });
    const csv = buildHistoryCsv(
      [
        session("late", new Date(2026, 5, 2, 9).getTime(), new Date(2026, 5, 2, 10).getTime()),
        session("early", new Date(2026, 4, 1, 9).getTime(), new Date(2026, 4, 1, 10).getTime()),
        session("open", new Date(2026, 5, 9, 9).getTime(), null),
        session("gone", new Date(2026, 5, 5, 9).getTime(), new Date(2026, 5, 5, 10).getTime(), { deletedAt: 1 }),
      ],
      exercises,
    );
    expect(parseCsv(csv).slice(1)).toEqual([
      ["2026-05-01", "", "Bench Press", "warmup", "100", "lb", "5", ""],
      ["2026-06-02", "", "Bench Press", "warmup", "100", "lb", "5", ""],
    ]);
  });

  it("names the file by local date", () => {
    expect(csvFileName(new Date(2026, 11, 3, 9))).toBe("logtracker-history-2026-12-03.csv");
  });
});

describe("backup reminder", () => {
  const day = 24 * 60 * 60 * 1000;
  const now = new Date(2026, 11, 24).getTime();
  const done = (endedAt: number) => ({ endedAt }) as Session;

  it("stays quiet with no history", () => {
    expect(backupReminderDue([], null, now)).toBe(false);
  });

  it("is due 14 days after the last export, not 13", () => {
    const sessions = [done(now - 40 * day)];
    expect(backupReminderDue(sessions, now - 13 * day, now)).toBe(false);
    expect(backupReminderDue(sessions, now - 14 * day, now)).toBe(true);
  });

  it("before a first export counts from the oldest finished workout", () => {
    expect(backupReminderDue([done(now - 3 * day)], null, now)).toBe(false);
    expect(backupReminderDue([done(now - 3 * day), done(now - 20 * day)], null, now)).toBe(true);
  });
});

describe("share as text", () => {
  it("lists each exercise with its done sets, labelling set types and bodyweight loads", () => {
    const exercises = [
      { id: "bench", name: "Bench Press" },
      { id: "pull", name: "Pull-up", exerciseType: "bodyweight_reps" },
    ] as Exercise[];
    const session: Session = {
      id: "s", startedAt: new Date(2026, 11, 24, 9, 0).getTime(),
      endedAt: new Date(2026, 11, 24, 9, 45).getTime(), updatedAt: 0, dayName: "Push",
      exercises: [
        { id: "a", exerciseId: "bench", position: 0, sets: [
          { id: "1", weight: 95, unit: "lb", reps: 8, done: true, type: "warmup" },
          { id: "2", weight: 135, unit: "lb", reps: 5, done: true },
          { id: "3", weight: 135, unit: "lb", reps: 5, done: false },
        ] },
        { id: "b", exerciseId: "pull", position: 1, sets: [
          { id: "4", weight: 0, unit: "lb", reps: 10, done: true },
        ] },
        { id: "c", exerciseId: "bench", position: 2, sets: [
          { id: "5", weight: 1, unit: "lb", reps: 1, done: false },
        ] },
      ],
    };
    expect(workoutShareText(session, exercises)).toBe(
      [
        "Push · Dec 24, 2026 · 45 min",
        "",
        "Bench Press",
        "95 lb × 8 (warmup)",
        "135 lb × 5",
        "",
        "Pull-up",
        "+0 lb × 10",
      ].join("\n"),
    );
  });
});
