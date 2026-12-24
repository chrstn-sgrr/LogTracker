import type { StoreApi } from "zustand";
import type { WarmupStep } from "../domain";
import type { PersistedState, Trash } from "../persistence";
import type {
  BodyweightEntry,
  Exercise,
  ExerciseNote,
  ExerciseType,
  Folder,
  MuscleGroup,
  ReadinessCheckIn,
  Session,
  SessionExercise,
  SetEntry,
  SetType,
  SetValuePatch,
  TemplateExercise,
  TemplateSet,
  TemplateWorkout,
  Unit,
} from "../types";

/** The store's set function; every change passes through the record stamps. */
export type AppSet = StoreApi<AppState>["setState"];

export interface AppState {
  exercises: Exercise[];
  sessions: Session[];
  activeSessionId: string | null;
  /** Epoch ms when the running rest ends; null when no rest is running. */
  restEndsAt: number | null;
  unit: Unit;
  accentId: string;
  roundedCorners: boolean;
  warmupScheme: WarmupStep[];
  bodyweightEntries: BodyweightEntry[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];
  /** One note per exercise, shown on it in every routine day and workout. */
  exerciseNotes: ExerciseNote[];
  /** Deleted records, kept out of every view and saved for a later sync. */
  trash: Trash;

  addCustomExercise: (
    name: string,
    muscleGroup: MuscleGroup,
    isMachine?: boolean,
    exerciseType?: ExerciseType,
  ) => void;
  /** Rename, regroup or retype a custom exercise; built-in exercises are left alone. */
  updateCustomExercise: (
    id: string,
    patch: {
      name?: string;
      muscleGroup?: MuscleGroup;
      exerciseType?: ExerciseType;
    },
  ) => void;
  /**
   * Set the note that follows an exercise into every routine day and
   * workout. An empty text clears it, which also hides older per-day notes.
   */
  setExerciseNote: (exerciseId: string, text: string) => void;
  /**
   * Replace an exercise in an open workout for today only. The routine day
   * keeps its planned exercise; the set count carries over, values start
   * from the new exercise's last time.
   */
  swapSessionExercise: (
    sessionId: string,
    sessionExerciseId: string,
    exerciseId: string,
  ) => void;
  /** Add a starter routine as a new routine folder; returns its id. */
  addStarterRoutine: (starterId: string) => string | null;
  /**
   * Delete a custom exercise. Workouts keep its entries under the saved name;
   * routine days drop it, since a day cannot be started from a missing exercise.
   */
  deleteCustomExercise: (id: string) => void;
  /** Start a rest that ends `seconds` from `now`, replacing any running one. */
  startRest: (seconds: number, now?: number) => void;
  /** Move the running rest's end by `deltaSeconds`; ends it when none is left. */
  adjustRest: (deltaSeconds: number, now?: number) => void;
  clearRest: () => void;
  startSession: (startedAt?: number) => string;
  addExerciseToSession: (sessionId: string, exerciseId: string) => void;
  removeExerciseFromSession: (
    sessionId: string,
    sessionExerciseId: string,
  ) => void;
  addExercisesToSession: (sessionId: string, exerciseIds: string[]) => void;
  moveExerciseInSession: (
    sessionId: string,
    sessionExerciseId: string,
    direction: -1 | 1,
  ) => void;
  addSet: (
    sessionId: string,
    sessionExerciseId: string,
    type?: SetType,
  ) => void;
  updateSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: SetValuePatch &
      Partial<Pick<SetEntry, "done" | "type" | "jointPain">>,
  ) => void;
  removeSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
  ) => void;
  updateSessionExercise: (
    sessionId: string,
    sessionExerciseId: string,
    patch: Partial<
      Pick<
        SessionExercise,
        | "machineBrand"
        | "notes"
        | "targetRepMin"
        | "targetRepMax"
        | "restSeconds"
        | "autoWarmups"
      >
    >,
  ) => void;
  setReadiness: (sessionId: string, readiness: ReadinessCheckIn) => void;
  finishSession: (sessionId: string) => void;
  discardSession: (sessionId: string) => void;
  /** Fix a set of a finished workout, ticks included; unlike updateSet it never regenerates auto warmups. */
  editFinishedSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: SetValuePatch & Partial<Pick<SetEntry, "type" | "done">>,
  ) => void;
  /** Add an empty working set to an exercise of a finished workout. */
  addFinishedSet: (sessionId: string, sessionExerciseId: string) => void;
  /** Remove a set from a finished workout. */
  removeFinishedSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
  ) => void;
  /** Put a removed set back at its old place; auto warmups follow in an open workout. */
  restoreSet: (
    sessionId: string,
    sessionExerciseId: string,
    set: SetEntry,
    index: number,
  ) => void;
  /** Change a finished workout's start and end; an end before the start is ignored. */
  editFinishedTimes: (
    sessionId: string,
    startedAt: number,
    endedAt: number,
  ) => void;
  /** Delete a finished workout; an open one is left for discardSession. */
  deleteFinishedSession: (sessionId: string) => void;
  setUnit: (unit: Unit) => void;
  setAccent: (id: string) => void;
  setRoundedCorners: (rounded: boolean) => void;
  setWarmupScheme: (scheme: WarmupStep[]) => void;
  logBodyweight: (weight: number, unit: Unit) => void;

  addFolder: (name: string) => string;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  addTemplateWorkout: (folderId: string, name: string) => string;
  renameTemplateWorkout: (id: string, name: string) => void;
  deleteTemplateWorkout: (id: string) => void;
  duplicateTemplateWorkout: (id: string) => string | null;
  /** Move a day one place up or down among the days of its routine. */
  moveTemplateWorkout: (id: string, direction: -1 | 1) => void;
  addExerciseToTemplate: (templateId: string, exerciseId: string) => void;
  removeExerciseFromTemplate: (
    templateId: string,
    templateExerciseId: string,
  ) => void;
  addExercisesToTemplate: (templateId: string, exerciseIds: string[]) => void;
  moveExerciseInTemplate: (
    templateId: string,
    templateExerciseId: string,
    direction: -1 | 1,
  ) => void;
  addSetToTemplate: (
    templateId: string,
    templateExerciseId: string,
    type?: SetType,
  ) => void;
  updateTemplateSet: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
    patch: Partial<
      Pick<
        TemplateSet,
        "weight" | "unit" | "type" | "seconds" | "distanceM" | "assistance"
      >
    >,
  ) => void;
  updateTemplateExercise: (
    templateId: string,
    templateExerciseId: string,
    patch: Partial<
      Pick<
        TemplateExercise,
        | "machineBrand"
        | "notes"
        | "repMin"
        | "repMax"
        | "restSeconds"
        | "autoWarmups"
      >
    >,
  ) => void;
  removeSetFromTemplate: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
  ) => void;
  startSessionFromTemplate: (templateId: string) => string;
  /** Replace all saved data, e.g. from an imported backup. */
  replaceData: (data: PersistedState) => void;
}
