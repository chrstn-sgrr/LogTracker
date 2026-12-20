import { MUSCLE_GROUPS } from "./types";
import type {
  Exercise,
  MuscleGroup,
  SetEntry,
  Session,
  SessionExercise,
  Unit,
} from "./types";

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

export type SetProgress = "yellow" | "green" | "purple";

export interface SetHighlights {
  weight: SetProgress | null;
  reps: SetProgress | null;
}

/**
 * F1-style highlight tiers for the weight and reps boxes.
 * The tier compares volume (weight x reps) as extra reps at the previous
 * weight: +1 equivalent rep = green, +2 or more = purple, otherwise yellow.
 * Progressing sets highlight changed weight and increased reps; non-progressing
 * sets highlight whichever boxes changed (both when identical).
 */
export function setHighlights(
  current: Pick<SetEntry, "weight" | "unit" | "reps" | "warmup">,
  previous: Pick<SetEntry, "weight" | "unit" | "reps" | "warmup">,
): SetHighlights {
  if (
    current.warmup ||
    previous.warmup ||
    current.weight <= 0 ||
    current.reps <= 0 ||
    previous.weight <= 0 ||
    previous.reps <= 0
  ) {
    return { weight: null, reps: null };
  }
  const currentWeight = convertWeight(current.weight, current.unit, previous.unit);
  const gained =
    (currentWeight * current.reps - previous.weight * previous.reps) /
    previous.weight;
  const eps = 1e-9;
  const tier: SetProgress =
    gained >= 2 - eps ? "purple" : gained >= 1 - eps ? "green" : "yellow";
  const weightChanged =
    Math.abs(currentWeight - previous.weight) > previous.weight * 1e-6;
  const repsChanged = current.reps !== previous.reps;
  if (tier !== "yellow") {
    return {
      weight: weightChanged ? tier : null,
      reps: current.reps > previous.reps ? tier : null,
    };
  }
  if (!weightChanged && !repsChanged) {
    return { weight: "yellow", reps: "yellow" };
  }
  return {
    weight: weightChanged ? "yellow" : null,
    reps: repsChanged ? "yellow" : null,
  };
}

/**
 * Pairs the set at `index` with the previous session's set of the same kind
 * (warmup vs working) and order, so warmups don't shift working comparisons.
 */
export function matchingPrevSet(
  currentSets: SetEntry[],
  index: number,
  previousSets: SetEntry[] | undefined,
): SetEntry | null {
  const current = currentSets[index];
  if (!current || !previousSets) return null;
  const kind = Boolean(current.warmup);
  const order =
    currentSets.slice(0, index + 1).filter((s) => Boolean(s.warmup) === kind)
      .length - 1;
  const matches = previousSets.filter((s) => Boolean(s.warmup) === kind);
  return matches[order] ?? null;
}

/** Total volume (weight x reps) over completed working sets, converted to `unit`. */
export function sessionVolume(session: Session, unit: Unit): number {
  let volume = 0;
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (set.done && !set.warmup) {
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

export interface ExerciseGroup {
  muscleGroup: MuscleGroup;
  equipmentGroups: {
    equipment: string;
    exercises: Exercise[];
  }[];
}

const EQUIPMENT_PRIORITY = ["Dumbbell", "Machine", "Bodyweight"];

/** Exercises grouped by muscle group, then equipment, names sorted. */
export function groupExercises(
  exercises: Exercise[],
  query: string,
): ExerciseGroup[] {
  const q = query.trim().toLowerCase();
  const filtered = exercises.filter((e) =>
    q ? e.name.toLowerCase().includes(q) : true,
  );
  return MUSCLE_GROUPS.map((muscleGroup) => {
    const byEquipment = new Map<string, Exercise[]>();
    for (const exercise of filtered) {
      if (exercise.muscleGroup !== muscleGroup) continue;
      const equipment =
        exercise.equipment ?? (exercise.isMachine ? "Machine" : "Free weight");
      byEquipment.set(equipment, [
        ...(byEquipment.get(equipment) ?? []),
        exercise,
      ]);
    }
    const equipmentGroups = [...byEquipment.entries()]
      .sort(([a], [b]) => {
        const rank = (name: string) => {
          const i = EQUIPMENT_PRIORITY.indexOf(name);
          return i === -1 ? EQUIPMENT_PRIORITY.length : i;
        };
        return rank(a) - rank(b) || a.localeCompare(b);
      })
      .map(([equipment, list]) => ({
        equipment,
        exercises: [...list].sort((a, b) => a.name.localeCompare(b.name)),
      }));
    return { muscleGroup, equipmentGroups };
  }).filter((group) => group.equipmentGroups.length > 0);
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
