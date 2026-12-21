import type { PersistStorage, StorageValue } from "zustand/middleware";
import { DEFAULT_WARMUP_SCHEME } from "./domain";
import type { WarmupStep } from "./domain";
import { createSeedExercises } from "./seed";
import { DEFAULT_ACCENT_ID, getAccentPreset } from "./theme";
import { MUSCLE_GROUPS } from "./types";
import type {
  BodyweightEntry,
  Exercise,
  Folder,
  MuscleGroup,
  Session,
  SessionExercise,
  SetEntry,
  TemplateExercise,
  TemplateSet,
  TemplateWorkout,
  Unit,
} from "./types";

export const STORAGE_KEY = "logtracker.state";
export const STORAGE_VERSION = 1;

/** Storage API shared by AsyncStorage on device and the in-memory test adapter. */
export interface KeyValueStorage {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
}

export interface PersistedState {
  exercises: Exercise[];
  sessions: Session[];
  activeSessionId: string | null;
  unit: Unit;
  accentId: string;
  roundedCorners: boolean;
  warmupScheme: WarmupStep[];
  bodyweightEntries: BodyweightEntry[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];
}

export function defaultPersistedState(): PersistedState {
  return {
    exercises: [],
    sessions: [],
    activeSessionId: null,
    unit: "lb",
    accentId: DEFAULT_ACCENT_ID,
    roundedCorners: false,
    warmupScheme: DEFAULT_WARMUP_SCHEME.map((step) => ({ ...step })),
    bodyweightEntries: [],
    folders: [],
    templateWorkouts: [],
  };
}

/** Seeded exercises ship with the app; only custom exercises are saved. */
export function selectPersistedState(state: PersistedState): PersistedState {
  return {
    exercises: state.exercises.filter((exercise) => exercise.isCustom),
    sessions: state.sessions,
    activeSessionId: state.activeSessionId,
    unit: state.unit,
    accentId: state.accentId,
    roundedCorners: state.roundedCorners,
    warmupScheme: state.warmupScheme,
    bodyweightEntries: state.bodyweightEntries,
    folders: state.folders,
    templateWorkouts: state.templateWorkouts,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUnit(value: unknown): value is Unit {
  return value === "lb" || value === "kg";
}

function isMuscleGroup(value: unknown): value is MuscleGroup {
  return (
    typeof value === "string" &&
    (MUSCLE_GROUPS as readonly string[]).includes(value)
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function sanitizeCustomExercises(value: unknown): Exercise[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set<string>();
  const exercises: Exercise[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (item.isCustom !== true) continue;
    if (typeof item.id !== "string" || item.id.length === 0) continue;
    if (typeof item.name !== "string" || item.name.length === 0) continue;
    if (!isMuscleGroup(item.muscleGroup)) continue;
    if (!isFiniteNumber(item.createdAt)) continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    exercises.push({
      id: item.id,
      name: item.name,
      muscleGroup: item.muscleGroup,
      isCustom: true,
      isMachine: typeof item.isMachine === "boolean" ? item.isMachine : false,
      equipment:
        typeof item.equipment === "string" ? item.equipment : undefined,
      primaryMuscle:
        typeof item.primaryMuscle === "string" ? item.primaryMuscle : undefined,
      secondaryMuscles: Array.isArray(item.secondaryMuscles)
        ? item.secondaryMuscles.filter((m): m is string => typeof m === "string")
        : undefined,
      createdAt: item.createdAt,
    });
  }
  return exercises;
}

function sanitizeWarmupScheme(value: unknown): WarmupStep[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const steps: WarmupStep[] = [];
  for (const step of value) {
    if (!isRecord(step)) return undefined;
    if (!isFiniteNumber(step.percent)) return undefined;
    if (step.percent < 0 || step.percent > 100) return undefined;
    if (typeof step.reps !== "string") return undefined;
    steps.push({ percent: step.percent, reps: step.reps });
  }
  return steps;
}

function isSetEntry(value: unknown): value is SetEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    isFiniteNumber(value.weight) &&
    isUnit(value.unit) &&
    isFiniteNumber(value.reps) &&
    typeof value.done === "boolean"
  );
}

function isSessionExercise(value: unknown): value is SessionExercise {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.exerciseId === "string" &&
    Array.isArray(value.sets) &&
    value.sets.every(isSetEntry)
  );
}

function isSession(value: unknown): value is Session {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    isFiniteNumber(value.startedAt) &&
    (value.endedAt === null || isFiniteNumber(value.endedAt)) &&
    Array.isArray(value.exercises) &&
    value.exercises.every(isSessionExercise)
  );
}

function isBodyweightEntry(value: unknown): value is BodyweightEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.date === "string" &&
    isFiniteNumber(value.weight) &&
    isUnit(value.unit)
  );
}

function isFolder(value: unknown): value is Folder {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    isFiniteNumber(value.createdAt)
  );
}

function isTemplateSet(value: unknown): value is TemplateSet {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    isFiniteNumber(value.weight) &&
    isUnit(value.unit)
  );
}

function isTemplateExercise(value: unknown): value is TemplateExercise {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.exerciseId === "string" &&
    Array.isArray(value.sets) &&
    value.sets.every(isTemplateSet)
  );
}

function isTemplateWorkout(value: unknown): value is TemplateWorkout {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.folderId === "string" &&
    isFiniteNumber(value.createdAt) &&
    Array.isArray(value.exercises) &&
    value.exercises.every(isTemplateExercise)
  );
}

export function sanitizePersistedState(value: unknown): PersistedState {
  const defaults = defaultPersistedState();
  if (!isRecord(value)) return defaults;

  const sessions = Array.isArray(value.sessions)
    ? value.sessions.filter(isSession)
    : defaults.sessions;
  let activeSessionId =
    value.activeSessionId === null || typeof value.activeSessionId === "string"
      ? value.activeSessionId
      : defaults.activeSessionId;
  if (
    activeSessionId !== null &&
    !sessions.some((session) => session.id === activeSessionId)
  ) {
    activeSessionId = null;
  }

  return {
    exercises: sanitizeCustomExercises(value.exercises) ?? defaults.exercises,
    sessions,
    activeSessionId,
    unit: isUnit(value.unit) ? value.unit : defaults.unit,
    accentId:
      typeof value.accentId === "string" &&
      getAccentPreset(value.accentId).id === value.accentId
        ? value.accentId
        : defaults.accentId,
    roundedCorners:
      typeof value.roundedCorners === "boolean"
        ? value.roundedCorners
        : defaults.roundedCorners,
    warmupScheme:
      sanitizeWarmupScheme(value.warmupScheme) ?? defaults.warmupScheme,
    bodyweightEntries: Array.isArray(value.bodyweightEntries)
      ? value.bodyweightEntries.filter(isBodyweightEntry)
      : defaults.bodyweightEntries,
    folders: Array.isArray(value.folders)
      ? value.folders.filter(isFolder)
      : defaults.folders,
    templateWorkouts: Array.isArray(value.templateWorkouts)
      ? value.templateWorkouts.filter(isTemplateWorkout)
      : defaults.templateWorkouts,
  };
}

/**
 * Merge persisted data over the store's initial state. Seeded exercises are
 * rebuilt from the app bundle and placed ahead of restored custom exercises so
 * seed data never has to be stored or duplicated.
 */
export function mergePersistedState<T extends PersistedState>(
  persistedState: unknown,
  currentState: T,
): T {
  if (persistedState === undefined || persistedState === null) {
    return currentState;
  }
  const restored = sanitizePersistedState(persistedState);
  const seeds = createSeedExercises();
  const seen = new Set(seeds.map((exercise) => exercise.id));
  const custom = restored.exercises.filter((exercise) => {
    if (!exercise.isCustom || seen.has(exercise.id)) return false;
    seen.add(exercise.id);
    return true;
  });
  return {
    ...currentState,
    ...restored,
    exercises: [...seeds, ...custom],
  };
}

export function migratePersistedState(
  persistedState: unknown,
  fromVersion: number,
): PersistedState {
  let migrated: unknown = persistedState;
  if (fromVersion < 1) {
    // Version 0 was an unversioned snapshot that could include the seeded
    // exercise list; version 1 saves custom exercises only.
    migrated = sanitizePersistedState(migrated);
  }
  return sanitizePersistedState(migrated);
}

type MaybePromise<T> = T | Promise<T>;

export function createVersionedStorage(
  adapter: KeyValueStorage,
): PersistStorage<PersistedState> {
  // A newer app version wrote the stored snapshot; refusing every later write
  // keeps that data intact if the person downgrades and keeps logging.
  let blockWrites = false;

  const remove = (name: string) => {
    try {
      const result = adapter.removeItem(name);
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // The key is already unreadable or unavailable; nothing else to clear.
    }
  };

  const parse = (
    name: string,
    raw: string | null,
  ): StorageValue<PersistedState> | null => {
    if (raw === null) return null;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      remove(name);
      return null;
    }
    if (!isRecord(parsed) || !isRecord(parsed.state)) {
      remove(name);
      return null;
    }
    const version =
      typeof parsed.version === "number" &&
      Number.isInteger(parsed.version) &&
      parsed.version >= 0
        ? parsed.version
        : 0;
    if (version > STORAGE_VERSION) {
      // Data written by a newer app version cannot be read here; start from
      // defaults instead of overwriting records this build cannot interpret.
      blockWrites = true;
      return null;
    }
    // Shape validation happens in mergePersistedState, so the raw payload can
    // cross the typed storage boundary without trusting its fields yet.
    return { state: parsed.state as unknown as PersistedState, version };
  };

  return {
    getItem: (name) => {
      let raw: MaybePromise<string | null>;
      try {
        raw = adapter.getItem(name);
      } catch {
        return null;
      }
      if (raw instanceof Promise) {
        return raw.then(
          (value) => parse(name, value),
          () => null,
        );
      }
      return parse(name, raw);
    },
    setItem: (name, value) => {
      if (blockWrites) return undefined;
      const serialized = JSON.stringify(value);
      try {
        const result = adapter.setItem(name, serialized);
        if (result instanceof Promise) return result.catch(() => undefined);
        return result;
      } catch {
        // Keep in-memory state usable; the next state change rewrites the full snapshot.
        return undefined;
      }
    },
    removeItem: (name) => {
      try {
        const result = adapter.removeItem(name);
        if (result instanceof Promise) return result.catch(() => undefined);
        return result;
      } catch {
        return undefined;
      }
    },
  };
}
