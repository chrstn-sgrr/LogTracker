import { MUSCLE_GROUPS } from "../types";
import type { Exercise, MuscleGroup } from "../types";

export interface ExerciseGroup {
  muscleGroup: MuscleGroup;
  equipmentGroups: {
    equipment: string;
    exercises: Exercise[];
  }[];
}

const EQUIPMENT_PRIORITY = ["Dumbbell", "Machine", "Bodyweight"];

/** Exercises grouped by muscle group, then equipment, names sorted. */
/** Equipment label shown for an exercise; custom ones fall back to their machine flag. */
export function exerciseEquipment(exercise: Exercise): string {
  return exercise.equipment ?? (exercise.isMachine ? "Machine" : "Free weight");
}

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
      const equipment = exerciseEquipment(exercise);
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
    x:
      values.length === 1
        ? width / 2
        : padX + (i / (values.length - 1)) * plotW,
    y: padY + (1 - (value - min) / (max - min)) * plotH,
  }));
}

/** Move the item with `id` one place up (-1) or down (1); other moves return the same array. */
export function moveItem<T extends { id: string }>(
  items: T[],
  id: string,
  direction: -1 | 1,
): T[] {
  const from = items.findIndex((item) => item.id === id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = items.slice();
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
