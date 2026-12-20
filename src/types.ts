export type MuscleGroup =
  | "chest"
  | "back"
  | "legs"
  | "shoulders"
  | "arms"
  | "core";

export type Unit = "lb" | "kg";

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  isCustom: boolean;
  isMachine?: boolean;
  equipment?: string;
  primaryMuscle?: string;
  secondaryMuscles?: string[];
  createdAt: number;
}

export interface SetEntry {
  id: string;
  weight: number;
  unit: Unit;
  reps: number;
  done: boolean;
  /** Warmup sets are excluded from volume and progression colors. */
  warmup?: boolean;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  /** e.g. "Life Fitness" - same exercise + brand progresses separately. */
  machineBrand?: string;
  notes?: string;
  /** Rep-range target snapshotted from the template, read-only in a session. */
  targetRepMin?: number;
  targetRepMax?: number;
  /** Rest after a done set, snapshotted from the template; undefined = default. */
  restSeconds?: number;
  sets: SetEntry[];
}

export interface Session {
  id: string;
  startedAt: number;
  endedAt: number | null;
  exercises: SessionExercise[];
}

export interface BodyweightEntry {
  id: string;
  /** Local day key, YYYY-MM-DD. One entry per day; re-logging replaces it. */
  date: string;
  weight: number;
  unit: Unit;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
}

export interface TemplateSet {
  id: string;
  weight: number;
  unit: Unit;
  warmup?: boolean;
}

export interface TemplateExercise {
  id: string;
  exerciseId: string;
  machineBrand?: string;
  notes?: string;
  /** Target rep range for the exercise (not per set); 0/undefined = unset. */
  repMin?: number;
  repMax?: number;
  /** Rest after a done set for this exercise; undefined = default. */
  restSeconds?: number;
  sets: TemplateSet[];
}

export interface TemplateWorkout {
  id: string;
  name: string;
  folderId: string;
  exercises: TemplateExercise[];
  createdAt: number;
}

export const MUSCLE_GROUPS: MuscleGroup[] = [
  "chest",
  "back",
  "legs",
  "shoulders",
  "arms",
  "core",
];
