import { generateWarmups, heaviestWorkingSet } from "../domain";
import type { WarmupStep } from "../domain";
import type { ExerciseNote, SessionExercise, SetEntry } from "../types";
import { uid } from "../uid";

/**
 * Rebuild warmup sets from the heaviest working set, preserving reps/done by
 * order. Warmups beyond the scheme's length are sets the person retyped as
 * warmup, so they are kept unless the scheme itself shrank (`dropExtra`).
 */
export function syncAutoWarmups(
  entry: SessionExercise,
  scheme: WarmupStep[],
  dropExtra = false,
): SessionExercise {
  if (!entry.autoWarmups) return entry;
  const heaviest = heaviestWorkingSet(entry.sets);
  if (!heaviest) return entry;
  const generated = generateWarmups(heaviest.weight, heaviest.unit, scheme);
  const oldWarmups = entry.sets.filter((s) => s.type === "warmup");
  const warmups: SetEntry[] = generated.map((g, i) => {
    const old = oldWarmups[i];
    return {
      id: old?.id ?? uid(),
      weight: g.weight,
      unit: g.unit,
      reps: old?.reps ?? 0,
      done: old?.done ?? false,
      type: "warmup",
      targetReps: g.targetReps,
    };
  });
  const extras = dropExtra ? [] : oldWarmups.slice(generated.length);
  const working = entry.sets.filter((s) => s.type !== "warmup");
  return { ...entry, sets: [...warmups, ...extras, ...working] };
}

/** The note that follows an exercise everywhere, or undefined when none was written. */
export function noteFor(
  notes: ExerciseNote[],
  exerciseId: string,
): string | undefined {
  return notes.find((n) => n.id === exerciseId)?.text;
}

/** The notes list with `text` saved for the exercise, added or changed. */
export function withNote(
  notes: ExerciseNote[],
  exerciseId: string,
  text: string,
): ExerciseNote[] {
  const existing = notes.find((n) => n.id === exerciseId);
  if (existing?.text === text) return notes;
  return existing
    ? notes.map((n) => (n.id === exerciseId ? { ...n, text } : n))
    : [...notes, { id: exerciseId, text, updatedAt: Date.now() }];
}
