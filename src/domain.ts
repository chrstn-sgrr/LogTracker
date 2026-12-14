import type { Session, SessionExercise, Unit } from "./types";

/** Brands compare case-insensitively, ignoring extra whitespace. */
export function normalizeBrand(brand?: string): string {
  return (brand ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Sessions are expected newest-first in the store.
 * Returns the most recent session exercise (with at least one set)
 * for `exerciseId` and `machineBrand`, optionally ignoring sessions
 * started at or after `beforeStartedAt` (used to exclude the session
 * currently being logged). Different brands progress separately;
 * brandless only matches brandless.
 */
export function lastPerformanceFor(
  exerciseId: string,
  sessions: Session[],
  beforeStartedAt?: number,
  machineBrand?: string,
): SessionExercise | null {
  const wanted = normalizeBrand(machineBrand);
  for (const session of sessions) {
    if (beforeStartedAt !== undefined && session.startedAt >= beforeStartedAt) {
      continue;
    }
    const entry = session.exercises.find(
      (e) =>
        e.exerciseId === exerciseId && normalizeBrand(e.machineBrand) === wanted,
    );
    if (entry && entry.sets.length > 0) {
      return entry;
    }
  }
  return null;
}

/** Total volume (weight x reps) over completed sets, converted to `unit`. */
export function sessionVolume(session: Session, unit: Unit): number {
  let volume = 0;
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (set.done) {
        volume += convertWeight(set.weight, set.unit, unit) * set.reps;
      }
    }
  }
  return volume;
}

export const LB_PER_KG = 2.2046226218;

export function convertWeight(weight: number, from: Unit, to: Unit): number {
  if (from === to) return weight;
  return from === "kg" ? weight * LB_PER_KG : weight / LB_PER_KG;
}

export function formatWeight(weight: number, unit: Unit): string {
  const rounded = Math.round(weight * 10) / 10;
  const display = rounded % 1 === 0 ? String(rounded) : rounded.toFixed(1);
  return `${display} ${unit}`;
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
