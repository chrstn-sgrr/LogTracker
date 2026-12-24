import { dayKey } from "./training-stats";
import type { Exercise, Session } from "./types";

export const CSV_HEADER = [
  "date",
  "day",
  "exercise",
  "set type",
  "weight",
  "unit",
  "reps",
  "seconds",
] as const;

/** Excel reads a UTF-8 file as ANSI without this mark, garbling accented names. */
const BOM = "\uFEFF";

function field(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * One row per done set of every finished, undeleted workout, oldest first.
 * `seconds` stays empty until sets can be timed; the column is part of the
 * file so a later version does not change its shape.
 */
export function buildHistoryCsv(
  sessions: Session[],
  exercises: Exercise[],
): string {
  const names = new Map(exercises.map((exercise) => [exercise.id, exercise.name]));
  const rows: string[] = [CSV_HEADER.join(",")];
  const finished = sessions
    .filter((s) => s.endedAt !== null && s.deletedAt === undefined)
    .sort((a, b) => a.startedAt - b.startedAt);
  for (const session of finished) {
    const date = dayKey(session.startedAt);
    const entries = [...session.exercises].sort((a, b) => a.position - b.position);
    for (const entry of entries) {
      const name = names.get(entry.exerciseId) ?? entry.exerciseName ?? "Exercise";
      for (const set of entry.sets) {
        if (!set.done) continue;
        rows.push(
          [
            date,
            session.dayName ?? "",
            name,
            set.type ?? "working",
            set.weight,
            set.unit,
            set.reps,
            "",
          ]
            .map(field)
            .join(","),
        );
      }
    }
  }
  return BOM + rows.join("\r\n") + "\r\n";
}

export function csvFileName(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `logtracker-history-${now.getFullYear()}-${month}-${day}.csv`;
}
