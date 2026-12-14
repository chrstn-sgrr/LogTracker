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
  /** Slug into @bryllim/workout-guide for CDN pose frames, if from the guide. */
  guideSlug?: string;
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
  sets: SetEntry[];
}

export interface Session {
  id: string;
  startedAt: number;
  endedAt: number | null;
  exercises: SessionExercise[];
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
}

export interface TemplateExercise {
  id: string;
  exerciseId: string;
  machineBrand?: string;
  notes?: string;
  /** Target rep range for the exercise (not per set); 0/undefined = unset. */
  repMin?: number;
  repMax?: number;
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
