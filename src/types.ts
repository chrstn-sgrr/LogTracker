export type MuscleGroup =
  | "chest"
  | "back"
  | "legs"
  | "shoulders"
  | "arms"
  | "core";

export type Unit = "lb" | "kg";

export type SetType =
  | "working"
  | "warmup"
  | "dropset"
  | "amrap"
  | "failure"
  | "backoff";

export type SleepQuality = "poor" | "okay" | "good";
export type Soreness = "none" | "mild" | "severe";
export type Nutrition = "missed" | "partial" | "met";
export type Stress = "low" | "moderate" | "high";

export interface ReadinessCheckIn {
  sleep: SleepQuality;
  soreness: Soreness;
  soreMuscles: MuscleGroup[];
  nutrition: Nutrition;
  preWorkoutMeal: boolean;
  stress: Stress;
}

/** The guide's logging kinds the app supports; absent means weight_reps. */
export type ExerciseType = "weight_reps" | "bodyweight_reps";

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  isCustom: boolean;
  isMachine?: boolean;
  /** Seeded from the guide; bodyweight sets store only the added weight. */
  exerciseType?: ExerciseType;
  equipment?: string;
  primaryMuscle?: string;
  secondaryMuscles?: string[];
  createdAt: number;
  /** Epoch ms of the last change; a later sync keeps the newer copy. */
  updatedAt: number;
  /** Epoch ms of the delete mark; a marked record is hidden from every view. */
  deletedAt?: number;
}

export interface SetEntry {
  id: string;
  weight: number;
  unit: Unit;
  reps: number;
  done: boolean;
  /** Warmup sets are excluded from volume and progression colors. */
  type?: SetType;
  /** Target reps for generated warmup sets, e.g. "6-10". */
  targetReps?: string;
  /** Joint discomfort flagged for this set. */
  jointPain?: boolean;
}

export interface SessionExercise {
  id: string;
  exerciseId: string;
  /** Name kept when a custom exercise is deleted, so history still reads it. */
  exerciseName?: string;
  /** e.g. "Life Fitness" - same exercise + brand progresses separately. */
  machineBrand?: string;
  notes?: string;
  /** Rep-range target snapshotted from the template, read-only in a session. */
  targetRepMin?: number;
  targetRepMax?: number;
  /** Rest after a done set, snapshotted from the template; undefined = default. */
  restSeconds?: number;
  /** Generate warmups from working weights instead of adding them manually. */
  autoWarmups?: boolean;
  sets: SetEntry[];
  /** Place among its siblings, counted from 0. */
  position: number;
}

export interface Session {
  id: string;
  startedAt: number;
  endedAt: number | null;
  exercises: SessionExercise[];
  /** Routine day this workout started from; absent for free-form workouts. */
  templateId?: string;
  /** Routine day name when the workout started, kept even if the day is renamed or deleted. */
  dayName?: string;
  readiness?: ReadinessCheckIn;
  /** Epoch ms of the last change; a later sync keeps the newer copy. */
  updatedAt: number;
  /** Epoch ms of the delete mark; a marked record is hidden from every view. */
  deletedAt?: number;
}

export interface BodyweightEntry {
  id: string;
  /** Local day key, YYYY-MM-DD. One entry per day; re-logging replaces it. */
  date: string;
  weight: number;
  unit: Unit;
  /** Epoch ms of the last change; a later sync keeps the newer copy. */
  updatedAt: number;
  /** Epoch ms of the delete mark; a marked record is hidden from every view. */
  deletedAt?: number;
}

export interface Folder {
  id: string;
  name: string;
  createdAt: number;
  /** Epoch ms of the last change; a later sync keeps the newer copy. */
  updatedAt: number;
  /** Epoch ms of the delete mark; a marked record is hidden from every view. */
  deletedAt?: number;
}

export interface TemplateSet {
  id: string;
  weight: number;
  unit: Unit;
  type?: SetType;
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
  /** Generate warmups from working weights instead of adding them manually. */
  autoWarmups?: boolean;
  sets: TemplateSet[];
  /** Place among its siblings, counted from 0. */
  position: number;
}

export interface TemplateWorkout {
  id: string;
  name: string;
  folderId: string;
  exercises: TemplateExercise[];
  createdAt: number;
  /** Epoch ms of the last change; a later sync keeps the newer copy. */
  updatedAt: number;
  /** Epoch ms of the delete mark; a marked record is hidden from every view. */
  deletedAt?: number;
  /** Place among the days of its routine folder, counted from 0. */
  position: number;
}

export const MUSCLE_GROUPS: MuscleGroup[] = [
  "chest",
  "back",
  "legs",
  "shoulders",
  "arms",
  "core",
];
