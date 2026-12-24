import { convertWeight, formatWeight, newestFirst } from "./domain";
import { formatDistance, formatSeconds } from "./set-kinds";
import type { SetKind } from "./set-kinds";
import type { Session, SetEntry, Unit } from "./types";

/** Past sessions of an assisted, timed or distance exercise, newest start first. */
export interface KindSessionRow {
  sessionId: string;
  at: number;
  brand: string;
  /** Done working sets that hold a value, in logged order. */
  sets: SetEntry[];
}

/** A done working set that holds what its kind logs. */
export function isKindSetLogged(set: SetEntry, kind: SetKind): boolean {
  if (!set.done || set.type === "warmup") return false;
  if (kind === "duration") return (set.seconds ?? 0) > 0;
  if (kind === "distance_duration") {
    return (set.seconds ?? 0) > 0 || (set.distanceM ?? 0) > 0;
  }
  return set.reps > 0;
}

export function kindSessionRows(
  exerciseId: string,
  sessions: Session[],
  kind: SetKind,
): KindSessionRow[] {
  const rows: KindSessionRow[] = [];
  for (const session of newestFirst(sessions)) {
    if (session.endedAt === null) continue;
    for (const entry of session.exercises) {
      if (entry.exerciseId !== exerciseId) continue;
      const sets = entry.sets.filter((s) => isKindSetLogged(s, kind));
      if (sets.length === 0) continue;
      rows.push({
        sessionId: session.id,
        at: session.endedAt,
        brand: (entry.machineBrand ?? "").trim(),
        sets,
      });
    }
  }
  return rows;
}

export type KindMetric =
  | "longest"
  | "totalTime"
  | "farthest"
  | "totalDistance"
  | "leastAssistance"
  | "bestReps";

export const KIND_METRIC_LABELS: Record<KindMetric, string> = {
  longest: "Longest",
  totalTime: "Total time",
  farthest: "Farthest",
  totalDistance: "Total distance",
  leastAssistance: "Least assistance",
  bestReps: "Best reps",
};

export function kindMetricsFor(kind: SetKind): KindMetric[] {
  switch (kind) {
    case "duration":
      return ["longest", "totalTime"];
    case "distance_duration":
      return ["farthest", "totalDistance", "longest"];
    case "assisted_bodyweight":
      return ["leastAssistance", "bestReps"];
    default:
      return [];
  }
}

function metricValue(row: KindSessionRow, metric: KindMetric, unit: Unit): number | null {
  const sum = (pick: (s: SetEntry) => number) =>
    row.sets.reduce((total, s) => total + pick(s), 0);
  switch (metric) {
    case "longest":
      return Math.max(...row.sets.map((s) => s.seconds ?? 0));
    case "totalTime":
      return sum((s) => s.seconds ?? 0);
    case "farthest":
      return Math.max(...row.sets.map((s) => s.distanceM ?? 0));
    case "totalDistance":
      return sum((s) => s.distanceM ?? 0);
    case "leastAssistance":
      return Math.min(
        ...row.sets.map((s) => convertWeight(s.assistance ?? 0, s.unit, unit)),
      );
    case "bestReps":
      return Math.max(...row.sets.map((s) => s.reps));
  }
}

/** One value per workout, oldest first. Zero is a real value for least assistance and a gap for the rest. */
export function kindSeries(
  rows: KindSessionRow[],
  metric: KindMetric,
  unit: Unit,
): { at: number; value: number }[] {
  const points: { at: number; value: number }[] = [];
  for (const row of rows) {
    const value = metricValue(row, metric, unit);
    if (value === null || (value <= 0 && metric !== "leastAssistance")) continue;
    points.push({ at: row.at, value });
  }
  return points.reverse();
}

export function formatKindMetric(
  metric: KindMetric,
  value: number,
  unit: Unit,
): string {
  switch (metric) {
    case "longest":
    case "totalTime":
      return formatSeconds(value);
    case "farthest":
    case "totalDistance":
      return formatDistance(value);
    case "leastAssistance":
      return value > 0 ? formatWeight(value, unit) : "Unassisted";
    case "bestReps":
      return `${Math.round(value)} reps`;
  }
}

/** Best marks across every session, for the stat boxes at the top of the page. */
export function kindRecordStats(
  kind: SetKind,
  rows: KindSessionRow[],
  unit: Unit,
): { label: string; value: string }[] {
  if (rows.length === 0) return [];
  const best = (metric: KindMetric, pick: "max" | "min") => {
    const values = rows
      .map((row) => metricValue(row, metric, unit))
      .filter((v): v is number => v !== null);
    return pick === "max" ? Math.max(...values) : Math.min(...values);
  };
  const stat = (label: string, metric: KindMetric, pick: "max" | "min") => ({
    label,
    value: formatKindMetric(metric, best(metric, pick), unit),
  });
  switch (kind) {
    case "duration":
      return [stat("Longest", "longest", "max")];
    case "distance_duration": {
      const stats = [stat("Farthest", "farthest", "max")];
      if (best("longest", "max") > 0) stats.push(stat("Longest", "longest", "max"));
      return stats;
    }
    case "assisted_bodyweight":
      return [stat("Least assistance", "leastAssistance", "min"), stat("Most reps", "bestReps", "max")];
    default:
      return [];
  }
}
