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

export const DEFAULT_REST_SECONDS = 90;

/** Rest choices for the routine picker: 30s steps up to 5 minutes. */
export const REST_OPTIONS: number[] = Array.from({ length: 10 }, (_, i) => (i + 1) * 30);

export function formatRestDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export interface ChartPoint {
  x: number;
  y: number;
}

/** Evenly spaced points scaled to the values' min/max range (with padding). */
export function chartPoints(
  values: number[],
  width: number,
  height: number,
): ChartPoint[] {
  if (values.length === 0 || width <= 12 || height <= 16) return [];
  const padX = 6;
  const padY = 8;
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  } else {
    const pad = (max - min) * 0.15;
    min -= pad;
    max += pad;
  }
  const plotW = width - padX * 2;
  const plotH = height - padY * 2;
  return values.map((value, i) => ({
    x: values.length === 1 ? width / 2 : padX + (i / (values.length - 1)) * plotW,
    y: padY + (1 - (value - min) / (max - min)) * plotH,
  }));
}

export function formatDateTime(timestamp: number): string {
  return new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
