import { isWarmupSet } from "./set-types";
import type { SetEntry, Unit } from "../types";
import { convertWeight } from "./sets";

export interface WarmupStep {
  percent: number;
  reps: string;
}

export const DEFAULT_WARMUP_SCHEME: WarmupStep[] = [
  { percent: 50, reps: "6-10" },
  { percent: 80, reps: "2-6" },
];

export function roundWarmupWeight(weight: number, unit: Unit): number {
  const step = unit === "lb" ? 5 : 2.5;
  return Math.max(step, Math.round(weight / step) * step);
}

export interface GeneratedWarmup {
  weight: number;
  unit: Unit;
  targetReps?: string;
}

/** Generate warmup sets from a working weight and scheme, rounded to plates. */
export function generateWarmups(
  workingWeight: number,
  unit: Unit,
  scheme: WarmupStep[],
): GeneratedWarmup[] {
  if (workingWeight <= 0) return [];
  return scheme
    .filter((s) => Number.isFinite(s.percent) && s.percent > 0)
    .map((s) => ({
      weight: roundWarmupWeight((workingWeight * s.percent) / 100, unit),
      unit,
      targetReps: s.reps.trim() || undefined,
    }));
}

/** Heaviest non-warmup set with a positive weight. */
export function heaviestWorkingSet<
  T extends Pick<SetEntry, "weight" | "unit" | "type">,
>(sets: T[]): T | null {
  let best: T | null = null;
  for (const set of sets) {
    if (isWarmupSet(set) || set.weight <= 0) continue;
    if (!best || convertWeight(set.weight, set.unit, best.unit) > best.weight) {
      best = set;
    }
  }
  return best;
}
