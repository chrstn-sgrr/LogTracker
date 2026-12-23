import { convertWeight, normalizeBrand } from "./domain";
import type {
  Folder,
  SetEntry,
  Session,
  SessionExercise,
  TemplateWorkout,
  Unit,
} from "./types";

/** Epley estimate: weight x (1 + reps / 30). */
export function estimatedOneRepMax(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return weight * (1 + reps / 30);
}

/**
 * A set that can set or break a record: finished, not a warmup, with a
 * weight and reps. Warmups never count toward records or volume.
 */
export function isRecordSet(
  set: Pick<SetEntry, "done" | "type" | "weight" | "reps">,
): boolean {
  return set.done && set.type !== "warmup" && set.weight > 0 && set.reps > 0;
}

export type RecordKind = "weight" | "reps" | "oneRepMax";

export const RECORD_LABELS: Record<RecordKind, string> = {
  weight: "Weight",
  reps: "Reps",
  oneRepMax: "Est. 1RM",
};

/** One exercise's best marks, all weights in pounds. */
export interface ExerciseRecords {
  heaviest: number;
  bestOneRepMax: number;
  /** Most reps at each weight, keyed by weight in tenths of a pound. */
  repsAtWeight: Map<number, number>;
}

const EPSILON = 1e-6;

function weightKey(weightLb: number): number {
  return Math.round(weightLb * 10);
}

export function emptyRecords(): ExerciseRecords {
  return { heaviest: 0, bestOneRepMax: 0, repsAtWeight: new Map() };
}

/** Which records `set` breaks against `records`; a mark with nothing before it is not a record. */
export function recordsBrokenBy(
  records: ExerciseRecords,
  set: Pick<SetEntry, "weight" | "unit" | "reps">,
): RecordKind[] {
  const weight = convertWeight(set.weight, set.unit, "lb");
  const broken: RecordKind[] = [];
  if (records.heaviest > 0 && weight > records.heaviest + EPSILON) {
    broken.push("weight");
  }
  const before = records.repsAtWeight.get(weightKey(weight));
  if (before !== undefined && set.reps > before) broken.push("reps");
  if (
    records.bestOneRepMax > 0 &&
    estimatedOneRepMax(weight, set.reps) > records.bestOneRepMax + EPSILON
  ) {
    broken.push("oneRepMax");
  }
  return broken;
}

/** Fold one set into `records`, in place. */
export function addSetToRecords(
  records: ExerciseRecords,
  set: Pick<SetEntry, "weight" | "unit" | "reps">,
): void {
  const weight = convertWeight(set.weight, set.unit, "lb");
  records.heaviest = Math.max(records.heaviest, weight);
  records.bestOneRepMax = Math.max(
    records.bestOneRepMax,
    estimatedOneRepMax(weight, set.reps),
  );
  const key = weightKey(weight);
  records.repsAtWeight.set(
    key,
    Math.max(records.repsAtWeight.get(key) ?? 0, set.reps),
  );
}

/** Records per exercise id over every finished set of `sessions`. */
export function computeRecords(
  sessions: Pick<Session, "exercises">[],
): Map<string, ExerciseRecords> {
  const all = new Map<string, ExerciseRecords>();
  for (const session of sessions) {
    for (const entry of session.exercises) {
      for (const set of entry.sets) {
        if (!isRecordSet(set)) continue;
        let records = all.get(entry.exerciseId);
        if (!records) {
          records = emptyRecords();
          all.set(entry.exerciseId, records);
        }
        addSetToRecords(records, set);
      }
    }
  }
  return all;
}

/** Heaviest, best estimated 1RM and the most reps at one weight, for display. */
export function recordSummary(
  records: ExerciseRecords | undefined,
  unit: Unit,
): {
  heaviest: number;
  bestOneRepMax: number;
  mostReps: { reps: number; weight: number } | null;
} | null {
  if (!records || records.heaviest <= 0) return null;
  let mostReps: { reps: number; weightLb: number } | null = null;
  for (const [key, reps] of records.repsAtWeight) {
    const weightLb = key / 10;
    if (
      !mostReps ||
      reps > mostReps.reps ||
      (reps === mostReps.reps && weightLb > mostReps.weightLb)
    ) {
      mostReps = { reps, weightLb };
    }
  }
  return {
    heaviest: convertWeight(records.heaviest, "lb", unit),
    bestOneRepMax: convertWeight(records.bestOneRepMax, "lb", unit),
    mostReps: mostReps
      ? { reps: mostReps.reps, weight: convertWeight(mostReps.weightLb, "lb", unit) }
      : null,
  };
}

/**
 * Records a session's sets beat, by set id. The marks to beat are the
 * earlier finished sessions plus the sets above it in this one, so one
 * session badges each mark once, on the set that first reached it.
 */
export function sessionRecordBadges(
  session: Session,
  sessions: Session[],
): Map<string, RecordKind[]> {
  const earlier = sessions.filter(
    (s) =>
      s.id !== session.id &&
      s.endedAt !== null &&
      s.startedAt < session.startedAt,
  );
  const records = computeRecords(earlier);
  const badges = new Map<string, RecordKind[]>();
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (!isRecordSet(set)) continue;
      let current = records.get(entry.exerciseId);
      if (!current) {
        current = emptyRecords();
        records.set(entry.exerciseId, current);
      }
      const broken = recordsBrokenBy(current, set);
      if (broken.length > 0) badges.set(set.id, broken);
      addSetToRecords(current, set);
    }
  }
  return badges;
}

/** Exercise ids with a record in a session, with the kinds broken, in workout order. */
export function sessionRecordList(
  session: Session,
  badges: Map<string, RecordKind[]>,
): { entry: SessionExercise; set: SetEntry; kinds: RecordKind[] }[] {
  const list: { entry: SessionExercise; set: SetEntry; kinds: RecordKind[] }[] = [];
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      const kinds = badges.get(set.id);
      if (kinds) list.push({ entry, set, kinds });
    }
  }
  return list;
}

export interface ExerciseSessionRow {
  sessionId: string;
  at: number;
  brand: string;
  /** Done working sets with reps, in logged order. */
  sets: SetEntry[];
  bestSet: SetEntry | null;
  /** Best estimated 1RM of the session, in the display unit. */
  oneRepMax: number;
}

/** Past finished sessions of one exercise, newest first; sessions are expected newest-first. */
export function exerciseSessionRows(
  exerciseId: string,
  sessions: Session[],
  unit: Unit,
): ExerciseSessionRow[] {
  const rows: ExerciseSessionRow[] = [];
  for (const session of sessions) {
    if (session.endedAt === null) continue;
    for (const entry of session.exercises) {
      if (entry.exerciseId !== exerciseId) continue;
      const sets = entry.sets.filter(
        (s) => s.done && s.type !== "warmup" && s.reps > 0,
      );
      if (sets.length === 0) continue;
      let bestSet: SetEntry | null = null;
      let oneRepMax = 0;
      for (const set of sets) {
        const estimate = estimatedOneRepMax(
          convertWeight(set.weight, set.unit, unit),
          set.reps,
        );
        if (estimate > oneRepMax) {
          oneRepMax = estimate;
          bestSet = set;
        }
      }
      rows.push({
        sessionId: session.id,
        at: session.endedAt,
        brand: (entry.machineBrand ?? "").trim(),
        sets,
        bestSet,
        oneRepMax,
      });
    }
  }
  return rows;
}

/** Rows split by machine brand the way lastPerformanceFor splits them; most recently used brand first. */
export function splitRowsByBrand(
  rows: ExerciseSessionRow[],
): { brand: string; rows: ExerciseSessionRow[] }[] {
  const groups = new Map<string, { brand: string; rows: ExerciseSessionRow[] }>();
  for (const row of rows) {
    const key = normalizeBrand(row.brand);
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { brand: row.brand, rows: [row] });
  }
  return [...groups.values()];
}

/** Monday 00:00 local time of the week containing `timestamp`. */
export function startOfWeek(timestamp: number): number {
  const d = new Date(timestamp);
  const sinceMonday = (d.getDay() + 6) % 7;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - sinceMonday).getTime();
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function weekHeading(weekStart: number, now: number): string {
  const thisWeek = startOfWeek(now);
  if (weekStart === thisWeek) return "This week";
  const last = new Date(thisWeek);
  last.setDate(last.getDate() - 7);
  if (weekStart === last.getTime()) return "Last week";
  const from = new Date(weekStart);
  const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6);
  const fromText = `${MONTHS[from.getMonth()]} ${from.getDate()}`;
  const toText =
    to.getMonth() === from.getMonth()
      ? String(to.getDate())
      : `${MONTHS[to.getMonth()]} ${to.getDate()}`;
  return `${fromText} – ${toText}`;
}

export interface WeekGroup {
  weekStart: number;
  sessions: Session[];
}

/** Finished sessions grouped under their Monday-start week, newest first. */
export function groupSessionsByWeek(sessions: Session[]): WeekGroup[] {
  const finished = sessions
    .filter((s) => s.endedAt !== null)
    .sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
  const groups: WeekGroup[] = [];
  for (const session of finished) {
    const weekStart = startOfWeek(session.endedAt ?? session.startedAt);
    const last = groups[groups.length - 1];
    if (last && last.weekStart === weekStart) last.sessions.push(session);
    else groups.push({ weekStart, sessions: [session] });
  }
  return groups;
}

/** Workouts finished since this week's Monday. */
export function workoutsThisWeek(sessions: Session[], now: number): number {
  const weekStart = startOfWeek(now);
  return sessions.filter((s) => s.endedAt !== null && s.endedAt >= weekStart)
    .length;
}

/** "52 min" or "1 h 05 min". */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")} min`;
}

/**
 * The routine day after the one finished most recently, in its routine's
 * order and wrapping to the first day. Before any routine workout is
 * done, or when that day is gone, the first day of the first routine.
 */
export function nextRoutineDay(
  sessions: Session[],
  folders: Folder[],
  templates: TemplateWorkout[],
): { template: TemplateWorkout; folder: Folder } | null {
  const daysOf = (folderId: string) =>
    templates.filter((t) => t.folderId === folderId);
  const first = () => {
    for (const folder of folders) {
      const [template] = daysOf(folder.id);
      if (template) return { template, folder };
    }
    return null;
  };

  let lastDone: Session | null = null;
  for (const session of sessions) {
    if (session.endedAt === null || !session.templateId) continue;
    if (!templates.some((t) => t.id === session.templateId)) continue;
    if (!lastDone || session.endedAt > (lastDone.endedAt ?? 0)) lastDone = session;
  }
  if (!lastDone) return first();

  const done = templates.find((t) => t.id === lastDone.templateId)!;
  const folder = folders.find((f) => f.id === done.folderId);
  if (!folder) return first();
  const days = daysOf(folder.id);
  const next = days[(days.findIndex((t) => t.id === done.id) + 1) % days.length];
  return { template: next, folder };
}
