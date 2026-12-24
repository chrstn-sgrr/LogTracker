import {
  convertWeight,
  countsTowardOneRepMax,
  hasDoneSet,
  isWarmupSet,
  newestFirst,
  normalizeBrand,
} from "./domain";
import type {
  Folder,
  SetEntry,
  Session,
  SessionExercise,
  TemplateWorkout,
  Unit,
} from "./types";

/** Epley loses accuracy past about 12 reps, so longer sets are left out of 1RM estimates. */
export const MAX_ONE_REP_MAX_REPS = 12;

/**
 * A set that may feed a 1RM estimate: a working, AMRAP or failure set of at
 * most 12 reps. Drop sets and back-off sets run on fatigue, so they would
 * overstate it.
 */
export function countsForOneRepMax(
  set: Pick<SetEntry, "type" | "reps">,
): boolean {
  return (
    countsTowardOneRepMax(set.type) &&
    set.reps > 0 &&
    set.reps <= MAX_ONE_REP_MAX_REPS
  );
}

/** Epley estimate: weight x (1 + reps / 30). */
export function estimatedOneRepMax(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  return weight * (1 + reps / 30);
}

/**
 * A set that can set or break a record: finished, not a warmup, with reps and
 * a weight. Bodyweight sets need no added weight. Warmups never count toward
 * records or volume.
 */
export function isRecordSet(
  set: Pick<SetEntry, "done" | "type" | "weight" | "reps">,
  bodyweight = false,
): boolean {
  return (
    set.done &&
    !isWarmupSet(set) &&
    (bodyweight || set.weight > 0) &&
    set.reps > 0
  );
}

export type RecordKind = "weight" | "reps" | "oneRepMax";

export const RECORD_LABELS: Record<RecordKind, string> = {
  weight: "Weight",
  reps: "Reps",
  oneRepMax: "Est. 1RM",
};

/** One exercise's best marks, all weights in pounds. */
export interface ExerciseRecords {
  /** Bodyweight exercises record reps, never a 1RM. */
  bodyweight: boolean;
  heaviest: number;
  bestOneRepMax: number;
  /** Most reps at each weight, keyed by weight in tenths of a pound. */
  repsAtWeight: Map<number, number>;
}

const EPSILON = 1e-6;
const NO_EXERCISES: ReadonlySet<string> = new Set();

function weightKey(weightLb: number): number {
  return Math.round(weightLb * 10);
}

export function emptyRecords(bodyweight = false): ExerciseRecords {
  return { bodyweight, heaviest: 0, bestOneRepMax: 0, repsAtWeight: new Map() };
}

/** Which records `set` breaks against `records`; a mark with nothing before it is not a record. */
export function recordsBrokenBy(
  records: ExerciseRecords,
  set: Pick<SetEntry, "weight" | "unit" | "reps" | "type">,
): RecordKind[] {
  const weight = convertWeight(set.weight, set.unit, "lb");
  const broken: RecordKind[] = [];
  if (records.heaviest > 0 && weight > records.heaviest + EPSILON) {
    broken.push("weight");
  }
  const before = records.repsAtWeight.get(weightKey(weight));
  if (before !== undefined && set.reps > before) broken.push("reps");
  if (
    !records.bodyweight &&
    countsForOneRepMax(set) &&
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
  set: Pick<SetEntry, "weight" | "unit" | "reps" | "type">,
): void {
  const weight = convertWeight(set.weight, set.unit, "lb");
  records.heaviest = Math.max(records.heaviest, weight);
  if (!records.bodyweight && countsForOneRepMax(set)) {
    records.bestOneRepMax = Math.max(
      records.bestOneRepMax,
      estimatedOneRepMax(weight, set.reps),
    );
  }
  const key = weightKey(weight);
  records.repsAtWeight.set(
    key,
    Math.max(records.repsAtWeight.get(key) ?? 0, set.reps),
  );
}

/** Records per exercise id over every finished set of `sessions`. */
export function computeRecords(
  sessions: Pick<Session, "exercises">[],
  bodyweightIds: ReadonlySet<string> = NO_EXERCISES,
): Map<string, ExerciseRecords> {
  const all = new Map<string, ExerciseRecords>();
  for (const session of sessions) {
    for (const entry of session.exercises) {
      for (const set of entry.sets) {
        if (!isRecordSet(set, bodyweightIds.has(entry.exerciseId))) continue;
        let records = all.get(entry.exerciseId);
        if (!records) {
          records = emptyRecords(bodyweightIds.has(entry.exerciseId));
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
  if (!records) return null;
  if (
    records.heaviest <= 0 &&
    !(records.bodyweight && records.repsAtWeight.size > 0)
  ) {
    return null;
  }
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
      ? {
          reps: mostReps.reps,
          weight: convertWeight(mostReps.weightLb, "lb", unit),
        }
      : null,
  };
}

/**
 * Records a session's sets beat, by set id. The marks to beat are the
 * earlier finished sessions plus the sets above it in this one, so one
 * session badges each mark once, on the set that first reached it.
 */
/** The last history folded into records, reused while its sessions and bodyweight ids stay the same. */
let folded: {
  sessions: Pick<Session, "exercises">[];
  bodyweightIds: ReadonlySet<string>;
  records: Map<string, ExerciseRecords>;
} | null = null;

function sameElements<T>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function sameIds(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const id of a) {
    if (!b.has(id)) return false;
  }
  return true;
}

/**
 * Records over `earlier`, as a copy. Typing in the workout in progress only
 * changes its own sessions, so the finished history it is compared with is
 * usually the same sessions and is folded once, not on every change.
 */
function recordsOver(
  earlier: Pick<Session, "exercises">[],
  bodyweightIds: ReadonlySet<string>,
): Map<string, ExerciseRecords> {
  if (
    !folded ||
    !sameElements(folded.sessions, earlier) ||
    !sameIds(folded.bodyweightIds, bodyweightIds)
  ) {
    folded = {
      sessions: earlier,
      bodyweightIds: new Set(bodyweightIds),
      records: computeRecords(earlier, bodyweightIds),
    };
  }
  const copy = new Map<string, ExerciseRecords>();
  for (const [id, records] of folded.records) {
    copy.set(id, { ...records, repsAtWeight: new Map(records.repsAtWeight) });
  }
  return copy;
}

export function sessionRecordBadges(
  session: Session,
  sessions: Session[],
  bodyweightIds: ReadonlySet<string> = NO_EXERCISES,
): Map<string, RecordKind[]> {
  const earlier = sessions.filter(
    (s) =>
      s.id !== session.id &&
      s.endedAt !== null &&
      s.startedAt < session.startedAt,
  );
  const records = recordsOver(earlier, bodyweightIds);
  const badges = new Map<string, RecordKind[]>();
  for (const entry of session.exercises) {
    const bodyweight = bodyweightIds.has(entry.exerciseId);
    for (const set of entry.sets) {
      if (!isRecordSet(set, bodyweight)) continue;
      let current = records.get(entry.exerciseId);
      if (!current) {
        current = emptyRecords(bodyweight);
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
  const list: { entry: SessionExercise; set: SetEntry; kinds: RecordKind[] }[] =
    [];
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
  /** Best estimated 1RM of the session in the display unit; 0 when no set qualifies. */
  oneRepMax: number;
  /** Most reps in one done working set. */
  bestReps: number;
}

/** Past finished sessions of one exercise, newest start first. */
export function exerciseSessionRows(
  exerciseId: string,
  sessions: Session[],
  unit: Unit,
  bodyweight = false,
): ExerciseSessionRow[] {
  const rows: ExerciseSessionRow[] = [];
  for (const session of newestFirst(sessions)) {
    if (session.endedAt === null) continue;
    for (const entry of session.exercises) {
      if (entry.exerciseId !== exerciseId) continue;
      const sets = entry.sets.filter(
        (s) => s.done && !isWarmupSet(s) && s.reps > 0,
      );
      if (sets.length === 0) continue;
      let bestSet: SetEntry | null = null;
      let oneRepMax = 0;
      let bestReps = 0;
      if (bodyweight) {
        for (const set of sets) {
          const better =
            set.reps > bestReps ||
            (set.reps === bestReps &&
              bestSet !== null &&
              convertWeight(set.weight, set.unit, "lb") >
                convertWeight(bestSet.weight, bestSet.unit, "lb"));
          if (better) {
            bestReps = set.reps;
            bestSet = set;
          }
        }
      } else {
        for (const set of sets) {
          bestReps = Math.max(bestReps, set.reps);
          if (!countsForOneRepMax(set)) continue;
          const estimate = estimatedOneRepMax(
            convertWeight(set.weight, set.unit, unit),
            set.reps,
          );
          if (estimate > oneRepMax) {
            oneRepMax = estimate;
            bestSet = set;
          }
        }
        if (!bestSet) {
          // No set qualifies for a 1RM (all drop sets or long sets); show the biggest by volume.
          let bestVolume = -1;
          for (const set of sets) {
            const volume = convertWeight(set.weight, set.unit, "lb") * set.reps;
            if (volume > bestVolume) {
              bestVolume = volume;
              bestSet = set;
            }
          }
        }
      }
      rows.push({
        sessionId: session.id,
        at: session.startedAt,
        brand: (entry.machineBrand ?? "").trim(),
        sets,
        bestSet,
        oneRepMax,
        bestReps,
      });
    }
  }
  // Sessions arrive newest-saved first; a workout edited or finished late must still sit by when it started.
  return rows.sort((a, b) => b.at - a.at);
}

/** Rows split by machine brand the way lastPerformanceFor splits them; most recently used brand first. */
export function splitRowsByBrand(
  rows: ExerciseSessionRow[],
): { brand: string; rows: ExerciseSessionRow[] }[] {
  const groups = new Map<
    string,
    { brand: string; rows: ExerciseSessionRow[] }
  >();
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
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate() - sinceMonday,
  ).getTime();
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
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

/** Finished sessions grouped under the Monday-start week they started in, newest start first. */
export function groupSessionsByWeek(sessions: Session[]): WeekGroup[] {
  const finished = sessions
    .filter((s) => s.endedAt !== null)
    .sort((a, b) => b.startedAt - a.startedAt);
  const groups: WeekGroup[] = [];
  for (const session of finished) {
    const weekStart = startOfWeek(session.startedAt);
    const last = groups[groups.length - 1];
    if (last && last.weekStart === weekStart) last.sessions.push(session);
    else groups.push({ weekStart, sessions: [session] });
  }
  return groups;
}

/** Workouts with a done set finished since this week's Monday. */
export function workoutsThisWeek(sessions: Session[], now: number): number {
  const weekStart = startOfWeek(now);
  return sessions.filter(
    (s) => s.endedAt !== null && s.endedAt >= weekStart && hasDoneSet(s),
  ).length;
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
    if (!hasDoneSet(session)) continue;
    if (!templates.some((t) => t.id === session.templateId)) continue;
    if (!lastDone || session.endedAt > (lastDone.endedAt ?? 0))
      lastDone = session;
  }
  if (!lastDone) return first();

  const done = templates.find((t) => t.id === lastDone.templateId)!;
  const folder = folders.find((f) => f.id === done.folderId);
  if (!folder) return first();
  const days = daysOf(folder.id);
  const next =
    days[(days.findIndex((t) => t.id === done.id) + 1) % days.length];
  return { template: next, folder };
}
