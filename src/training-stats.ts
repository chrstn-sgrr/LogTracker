import { convertWeight, hasDoneSet, isWarmupSet } from "./domain";
import { isRecordSet, startOfWeek } from "./progress";
import type { ExerciseSessionRow } from "./progress";
import type { Exercise, MuscleGroup, Session, Unit } from "./types";

/** The guide names finer muscles than the six groups the app shows; cardio and grip have no group. */
const GROUP_OF_MUSCLE: Record<string, MuscleGroup> = {
  chest: "chest",
  back: "back",
  lats: "back",
  "upper back": "back",
  "lower back": "back",
  "posterior chain": "back",
  quads: "legs",
  hamstrings: "legs",
  glutes: "legs",
  calves: "legs",
  adductors: "legs",
  legs: "legs",
  shoulders: "shoulders",
  "rear delts": "shoulders",
  biceps: "arms",
  triceps: "arms",
  forearms: "arms",
  core: "core",
};

/** What one set credits a muscle group that is only a secondary mover. */
export const SECONDARY_SET_CREDIT = 0.5;

export function muscleGroupOfName(name: string): MuscleGroup | undefined {
  return GROUP_OF_MUSCLE[name.trim().toLowerCase()];
}

/**
 * The groups one set of `exercise` works and the credit each earns: 1 for the
 * primary group, 0.5 for a group reached only by secondary muscles. A group
 * is credited once per set, at its highest credit. Custom exercises have only
 * their muscle group.
 */
export function muscleCredits(
  exercise: Pick<
    Exercise,
    "muscleGroup" | "primaryMuscle" | "secondaryMuscles"
  >,
): Map<MuscleGroup, number> {
  const credits = new Map<MuscleGroup, number>();
  const primary =
    (exercise.primaryMuscle && muscleGroupOfName(exercise.primaryMuscle)) ||
    exercise.muscleGroup;
  credits.set(primary, 1);
  for (const name of exercise.secondaryMuscles ?? []) {
    const group = muscleGroupOfName(name);
    if (group && !credits.has(group)) credits.set(group, SECONDARY_SET_CREDIT);
  }
  return credits;
}

/**
 * Done working-type sets per muscle group in the Monday-start week holding
 * `weekStart`, from finished workouts. Warmups never count. Deleted
 * exercises keep their sets out, since their muscles are no longer known.
 */
export function weeklyMuscleSets(
  sessions: Pick<Session, "endedAt" | "exercises">[],
  exercises: Pick<
    Exercise,
    "id" | "muscleGroup" | "primaryMuscle" | "secondaryMuscles"
  >[],
  weekStart: number,
): Record<MuscleGroup, number> {
  const start = startOfWeek(weekStart);
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const totals: Record<MuscleGroup, number> = {
    chest: 0,
    back: 0,
    legs: 0,
    shoulders: 0,
    arms: 0,
    core: 0,
  };
  const byId = new Map(exercises.map((e) => [e.id, e]));
  for (const session of sessions) {
    if (session.endedAt === null) continue;
    if (session.endedAt < start || session.endedAt >= end.getTime()) continue;
    for (const entry of session.exercises) {
      const exercise = byId.get(entry.exerciseId);
      if (!exercise) continue;
      const done = entry.sets.filter((s) => s.done && !isWarmupSet(s)).length;
      if (done === 0) continue;
      for (const [group, credit] of muscleCredits(exercise)) {
        totals[group] += done * credit;
      }
    }
  }
  return totals;
}

export const REP_MAX_TARGETS = [1, 3, 5, 8, 10] as const;

export interface RepMax {
  reps: number;
  /** Heaviest weight lifted for at least `reps` reps, in the display unit; null when never done. */
  weight: number | null;
  /** Finish time of the workout that set it. */
  at: number | null;
}

/**
 * Heaviest weight done for at least 1, 3, 5, 8 and 10 reps. A set of more
 * reps also counts for a lower target, so the column never decreases down
 * the list. Warmups, unticked sets and zero-weight sets are left out.
 */
export function repMaxes(
  exerciseId: string,
  sessions: Pick<Session, "endedAt" | "exercises">[],
  unit: Unit,
): RepMax[] {
  const best = REP_MAX_TARGETS.map<RepMax>((reps) => ({
    reps,
    weight: null,
    at: null,
  }));
  for (const session of sessions) {
    if (session.endedAt === null) continue;
    for (const entry of session.exercises) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!isRecordSet(set)) continue;
        const weight = convertWeight(set.weight, set.unit, unit);
        for (const target of best) {
          if (set.reps < target.reps) continue;
          if (target.weight === null || weight > target.weight) {
            target.weight = weight;
            target.at = session.endedAt;
          }
        }
      }
    }
  }
  return best;
}

export type ChartMetric =
  "oneRepMax" | "heaviest" | "volume" | "bestReps" | "totalReps";

export const METRIC_LABELS: Record<ChartMetric, string> = {
  oneRepMax: "Est. 1RM",
  heaviest: "Heaviest",
  volume: "Volume",
  bestReps: "Best reps",
  totalReps: "Total reps",
};

export function chartMetricsFor(bodyweight: boolean): ChartMetric[] {
  return bodyweight
    ? ["bestReps", "totalReps"]
    : ["oneRepMax", "heaviest", "volume"];
}

export interface ChartSeriesPoint {
  at: number;
  value: number;
}

/**
 * One value per workout for the chart, oldest first. `rows` come newest
 * first from exerciseSessionRows. Sessions without a value for the metric,
 * such as a 1RM when every set was a long drop set, are left out.
 */
export function chartSeries(
  rows: ExerciseSessionRow[],
  metric: ChartMetric,
  unit: Unit,
): ChartSeriesPoint[] {
  const points: ChartSeriesPoint[] = [];
  for (const row of rows) {
    let value = 0;
    switch (metric) {
      case "oneRepMax":
        value = row.oneRepMax;
        break;
      case "bestReps":
        value = row.bestReps;
        break;
      case "totalReps":
        value = row.sets.reduce((sum, s) => sum + s.reps, 0);
        break;
      case "heaviest":
        value = Math.max(
          0,
          ...row.sets.map((s) => convertWeight(s.weight, s.unit, unit)),
        );
        break;
      case "volume":
        value = row.sets.reduce(
          (sum, s) => sum + convertWeight(s.weight, s.unit, unit) * s.reps,
          0,
        );
        break;
    }
    if (value > 0) points.push({ at: row.at, value });
  }
  return points.reverse();
}

/** Local calendar day as YYYY-MM-DD. */
export function dayKey(timestamp: number): string {
  const d = new Date(timestamp);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/** Days with a finished workout that has at least one done set, mapped to the workouts that day. */
export function trainingDays(sessions: Session[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const session of sessions) {
    if (session.endedAt === null || !hasDoneSet(session)) continue;
    const key = dayKey(session.endedAt);
    days.set(key, (days.get(key) ?? 0) + 1);
  }
  return days;
}

/**
 * Weeks in a row with at least one workout. A week that has not had one yet
 * does not break the count while it is still running, so on a Monday the
 * streak shows last week's run.
 */
export function weeksInARow(sessions: Session[], now: number): number {
  const weeks = new Set<number>();
  for (const session of sessions) {
    if (session.endedAt === null || !hasDoneSet(session)) continue;
    weeks.add(startOfWeek(session.endedAt));
  }
  let cursor = new Date(startOfWeek(now));
  if (!weeks.has(cursor.getTime())) cursor.setDate(cursor.getDate() - 7);
  let count = 0;
  while (weeks.has(cursor.getTime())) {
    count += 1;
    cursor = new Date(
      cursor.getFullYear(),
      cursor.getMonth(),
      cursor.getDate() - 7,
    );
  }
  return count;
}

export interface CalendarCell {
  key: string;
  day: number;
  workouts: number;
  inMonth: boolean;
}

/** A month as Monday-first weeks, padded with the neighbouring months' days. */
export function monthGrid(
  year: number,
  month: number,
  days: Map<string, number>,
): CalendarCell[][] {
  const first = new Date(year, month, 1);
  const start = new Date(year, month, 1 - ((first.getDay() + 6) % 7));
  const weeks: CalendarCell[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: CalendarCell[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + w * 7 + d,
      );
      const key = dayKey(date.getTime());
      week.push({
        key,
        day: date.getDate(),
        workouts: days.get(key) ?? 0,
        inMonth: date.getMonth() === month,
      });
    }
    if (w >= 4 && !week.some((c) => c.inMonth)) break;
    weeks.push(week);
  }
  return weeks;
}
