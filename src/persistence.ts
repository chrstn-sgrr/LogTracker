import type { PersistStorage, StorageValue } from "zustand/middleware";
import { DEFAULT_WARMUP_SCHEME } from "./domain";
import type { WarmupStep } from "./domain";
import { createSeedExercises } from "./seed";
import { DEFAULT_ACCENT_ID, getAccentPreset } from "./theme";
import { MUSCLE_GROUPS } from "./types";
import { uid } from "./uid";
import type {
  BodyweightEntry,
  Exercise,
  ExerciseNote,
  ExerciseType,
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
export const STORAGE_VERSION = 3;
/** Newest version whose whole snapshot lives under STORAGE_KEY alone. */
const WHOLE_SNAPSHOT_VERSION = 2;

/** Storage API shared by the device adapters (SQLite kv-store, local storage) and the in-memory test adapter. */
export interface KeyValueStorage {
  getItem: (key: string) => string | null | Promise<string | null>;
  setItem: (key: string, value: string) => void | Promise<void>;
  removeItem: (key: string) => void | Promise<void>;
}

/**
 * What a saved snapshot and a backup file hold. Its record arrays include
 * deleted records (carrying `deletedAt`) so a later sync can tell a delete
 * from a record it has never seen; the store keeps those apart in `trash`.
 */
export interface PersistedState {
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
  exerciseNotes: ExerciseNote[];
}

/** Deleted records, kept out of every view and saved with their collection. */
export interface Trash {
  exercises: Exercise[];
  sessions: Session[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];
  bodyweightEntries: BodyweightEntry[];
  exerciseNotes: ExerciseNote[];
}

export function emptyTrash(): Trash {
  return {
    exercises: [],
    sessions: [],
    folders: [],
    templateWorkouts: [],
    bodyweightEntries: [],
    exerciseNotes: [],
  };
}

export function defaultPersistedState(): PersistedState {
  return {
    exercises: [],
    sessions: [],
    activeSessionId: null,
    restEndsAt: null,
    unit: "lb",
    accentId: DEFAULT_ACCENT_ID,
    roundedCorners: false,
    warmupScheme: DEFAULT_WARMUP_SCHEME.map((step) => ({ ...step })),
    bodyweightEntries: [],
    folders: [],
    templateWorkouts: [],
    exerciseNotes: [],
  };
}

/** Seeded exercises ship with the app; only custom exercises are saved. */
export function selectPersistedState(
  state: PersistedState & { trash: Trash },
): PersistedState {
  return {
    exercises: [
      ...state.exercises.filter((exercise) => exercise.isCustom),
      ...state.trash.exercises,
    ],
    sessions: [...state.sessions, ...state.trash.sessions],
    activeSessionId: state.activeSessionId,
    restEndsAt: state.restEndsAt,
    unit: state.unit,
    accentId: state.accentId,
    roundedCorners: state.roundedCorners,
    warmupScheme: state.warmupScheme,
    bodyweightEntries: [
      ...state.bodyweightEntries,
      ...state.trash.bodyweightEntries,
    ],
    folders: [...state.folders, ...state.trash.folders],
    templateWorkouts: [
      ...state.templateWorkouts,
      ...state.trash.templateWorkouts,
    ],
    exerciseNotes: [...state.exerciseNotes, ...state.trash.exerciseNotes],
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

const EXERCISE_TYPES: readonly string[] = [
  "weight_reps",
  "bodyweight_reps",
  "assisted_bodyweight",
  "duration",
  "distance_duration",
];

function isExerciseType(value: unknown): value is ExerciseType {
  return typeof value === "string" && EXERCISE_TYPES.includes(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * `updatedAt` falls back to a timestamp the record already carries, never to
 * the clock, so migrating old data does not make every record look edited now.
 */
function syncFields(
  item: Record<string, unknown>,
  fallbackUpdatedAt: number,
): { updatedAt: number; deletedAt?: number } {
  return {
    updatedAt: isFiniteNumber(item.updatedAt)
      ? item.updatedAt
      : fallbackUpdatedAt,
    ...(isFiniteNumber(item.deletedAt) ? { deletedAt: item.deletedAt } : {}),
  };
}

/** Positions follow array order when a record has none; sorting is stable. */
function byPosition<T extends { position?: unknown }>(items: T[]): T[] {
  const placed = items.map((item, index) => ({
    item,
    position: isFiniteNumber(item.position) ? item.position : index,
    index,
  }));
  placed.sort((a, b) => a.position - b.position || a.index - b.index);
  return placed.map(({ item }) => item);
}

function numbered<T extends object>(items: T[]): (T & { position: number })[] {
  return items.map((item, position) => ({ ...item, position }));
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
      exerciseType: isExerciseType(item.exerciseType)
        ? item.exerciseType
        : undefined,
      equipment:
        typeof item.equipment === "string" ? item.equipment : undefined,
      primaryMuscle:
        typeof item.primaryMuscle === "string" ? item.primaryMuscle : undefined,
      secondaryMuscles: Array.isArray(item.secondaryMuscles)
        ? item.secondaryMuscles.filter((m): m is string => typeof m === "string")
        : undefined,
      createdAt: item.createdAt,
      ...syncFields(item, item.createdAt),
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

/** A value a newer set kind may carry: absent, or a finite number that is not negative. */
function isOptionalAmount(value: unknown): boolean {
  return value === undefined || (isFiniteNumber(value) && value >= 0);
}

function isSetEntry(value: unknown): value is SetEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    isFiniteNumber(value.weight) &&
    isUnit(value.unit) &&
    isFiniteNumber(value.reps) &&
    typeof value.done === "boolean" &&
    isOptionalAmount(value.seconds) &&
    isOptionalAmount(value.distanceM) &&
    isOptionalAmount(value.assistance)
  );
}

// Sessions, exercises and sets are filtered level by level so one malformed
// set costs only itself, never the workout that holds it.
function sanitizeSessionExercises(value: unknown): SessionExercise[] | null {
  if (!Array.isArray(value)) return null;
  const exercises: SessionExercise[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || typeof item.exerciseId !== "string") {
      continue;
    }
    if (!Array.isArray(item.sets)) continue;
    exercises.push({
      ...(item as unknown as SessionExercise),
      sets: item.sets.filter(isSetEntry),
    });
  }
  return numbered(byPosition(exercises));
}

function sanitizeSessions(value: unknown[]): Session[] {
  const sessions: Session[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string") continue;
    if (!isFiniteNumber(item.startedAt)) continue;
    if (item.endedAt !== null && !isFiniteNumber(item.endedAt)) continue;
    const exercises = sanitizeSessionExercises(item.exercises);
    if (!exercises) continue;
    const session = {
      ...(item as unknown as Session),
      exercises,
      ...syncFields(item, isFiniteNumber(item.endedAt) ? item.endedAt : item.startedAt),
    };
    if (typeof session.templateId !== "string") delete session.templateId;
    if (typeof session.dayName !== "string") delete session.dayName;
    sessions.push(session);
  }
  // Newest start first, whatever order a file or a sync delivered them in.
  return sessions.sort((a, b) => b.startedAt - a.startedAt);
}

function sanitizeBodyweightEntries(value: unknown[]): BodyweightEntry[] {
  return value.filter(isBodyweightEntry).map((entry) => ({
    ...entry,
    ...syncFields(
      entry as unknown as Record<string, unknown>,
      Number.isFinite(Date.parse(entry.date)) ? Date.parse(entry.date) : 0,
    ),
  }));
}

function sanitizeFolders(value: unknown[]): Folder[] {
  return value.filter(isFolder).map((folder) => ({
    ...folder,
    ...syncFields(folder as unknown as Record<string, unknown>, folder.createdAt),
  }));
}

function isBodyweightEntry(
  value: unknown,
): value is Omit<BodyweightEntry, "updatedAt"> {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === "string" &&
    typeof value.date === "string" &&
    isFiniteNumber(value.weight) &&
    isUnit(value.unit)
  );
}

function isFolder(value: unknown): value is Omit<Folder, "updatedAt"> {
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
    isUnit(value.unit) &&
    isOptionalAmount(value.seconds) &&
    isOptionalAmount(value.distanceM) &&
    isOptionalAmount(value.assistance)
  );
}

function sanitizeTemplateExercises(value: unknown): TemplateExercise[] | null {
  if (!Array.isArray(value)) return null;
  const exercises: TemplateExercise[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || typeof item.exerciseId !== "string") {
      continue;
    }
    if (!Array.isArray(item.sets)) continue;
    exercises.push({
      ...(item as unknown as TemplateExercise),
      sets: item.sets.filter(isTemplateSet),
    });
  }
  return numbered(byPosition(exercises));
}

function sanitizeTemplateWorkouts(value: unknown[]): TemplateWorkout[] {
  const workouts: TemplateWorkout[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (
      typeof item.id !== "string" ||
      typeof item.name !== "string" ||
      typeof item.folderId !== "string" ||
      !isFiniteNumber(item.createdAt)
    ) {
      continue;
    }
    const exercises = sanitizeTemplateExercises(item.exercises);
    if (!exercises) continue;
    workouts.push({
      ...(item as unknown as TemplateWorkout),
      exercises,
      ...syncFields(item, item.createdAt),
    });
  }
  // Each routine's days are numbered 0.. in their own order.
  const sorted = byPosition(workouts);
  const counts = new Map<string, number>();
  return sorted.map((workout) => {
    const position = counts.get(workout.folderId) ?? 0;
    counts.set(workout.folderId, position + 1);
    return { ...workout, position };
  });
}

function sanitizeExerciseNotes(value: unknown[]): ExerciseNote[] {
  const seen = new Set<string>();
  const notes: ExerciseNote[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    if (typeof item.id !== "string" || item.id.length === 0) continue;
    if (typeof item.text !== "string") continue;
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    notes.push({ id: item.id, text: item.text, ...syncFields(item, 0) });
  }
  return notes;
}

export function sanitizePersistedState(value: unknown): PersistedState {
  const defaults = defaultPersistedState();
  if (!isRecord(value)) return defaults;

  const sessions = Array.isArray(value.sessions)
    ? sanitizeSessions(value.sessions)
    : defaults.sessions;
  let activeSessionId =
    value.activeSessionId === null || typeof value.activeSessionId === "string"
      ? value.activeSessionId
      : defaults.activeSessionId;
  if (
    activeSessionId !== null &&
    !sessions.some(
      (session) => session.id === activeSessionId && session.deletedAt === undefined,
    )
  ) {
    activeSessionId = null;
  }

  return {
    exercises: sanitizeCustomExercises(value.exercises) ?? defaults.exercises,
    sessions,
    activeSessionId,
    restEndsAt:
      activeSessionId !== null &&
      typeof value.restEndsAt === "number" &&
      Number.isFinite(value.restEndsAt)
        ? value.restEndsAt
        : defaults.restEndsAt,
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
      ? sanitizeBodyweightEntries(value.bodyweightEntries)
      : defaults.bodyweightEntries,
    folders: Array.isArray(value.folders)
      ? sanitizeFolders(value.folders)
      : defaults.folders,
    templateWorkouts: Array.isArray(value.templateWorkouts)
      ? sanitizeTemplateWorkouts(value.templateWorkouts)
      : defaults.templateWorkouts,
    exerciseNotes: Array.isArray(value.exerciseNotes)
      ? sanitizeExerciseNotes(value.exerciseNotes)
      : defaults.exerciseNotes,
  };
}

/** Split a collection into the records people see and the deleted ones. */
function partitionDeleted<T extends { deletedAt?: number }>(
  records: T[],
): { live: T[]; deleted: T[] } {
  const live: T[] = [];
  const deleted: T[] = [];
  for (const record of records) {
    (record.deletedAt === undefined ? live : deleted).push(record);
  }
  return { live, deleted };
}

/**
 * Merge persisted data over the store's initial state. Seeded exercises are
 * rebuilt from the app bundle and placed ahead of restored custom exercises so
 * seed data never has to be stored or duplicated. Deleted records move to
 * `trash`, so no view ever reads them.
 */
export function mergePersistedState<T extends PersistedState & { trash: Trash }>(
  persistedState: unknown,
  currentState: T,
): T {
  if (persistedState === undefined || persistedState === null) {
    return currentState;
  }
  const restored = sanitizePersistedState(persistedState);
  const seeds = createSeedExercises();
  const seen = new Set(seeds.map((exercise) => exercise.id));
  const customs = partitionDeleted(
    restored.exercises.filter((exercise) => {
      if (!exercise.isCustom || seen.has(exercise.id)) return false;
      seen.add(exercise.id);
      return true;
    }),
  );
  const sessions = partitionDeleted(restored.sessions);
  const folders = partitionDeleted(restored.folders);
  const templates = partitionDeleted(restored.templateWorkouts);
  const weighIns = partitionDeleted(restored.bodyweightEntries);
  const notes = partitionDeleted(restored.exerciseNotes);
  return {
    ...currentState,
    ...restored,
    exercises: [...seeds, ...customs.live],
    sessions: sessions.live,
    folders: folders.live,
    templateWorkouts: templates.live,
    bodyweightEntries: weighIns.live,
    exerciseNotes: notes.live,
    trash: {
      exercises: customs.deleted,
      sessions: sessions.deleted,
      folders: folders.deleted,
      templateWorkouts: templates.deleted,
      bodyweightEntries: weighIns.deleted,
      exerciseNotes: notes.deleted,
    },
  };
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

/**
 * Version 2: rewrite every record id that is not a UUID. Ids other records
 * point at (sessions, folders, custom exercises) go through a map so activeSessionId,
 * folderId and exerciseId follow; seeded exercise ids are bundled constants
 * and keep their value.
 */
function rewriteIdsToUuids(state: PersistedState): PersistedState {
  const fresh = (id: string, map?: Map<string, string>): string => {
    if (isUuid(id)) return id;
    const known = map?.get(id);
    if (known) return known;
    const next = uid();
    map?.set(id, next);
    return next;
  };
  const sessionIds = new Map<string, string>();
  const folderIds = new Map<string, string>();
  const exerciseIds = new Map<string, string>();

  const exercises = state.exercises.map((e) => ({
    ...e,
    id: fresh(e.id, exerciseIds),
  }));
  const sessions = state.sessions.map((session) => ({
    ...session,
    id: fresh(session.id, sessionIds),
  }));
  const folders = state.folders.map((f) => ({
    ...f,
    id: fresh(f.id, folderIds),
  }));
  const followExercise = (id: string) => exerciseIds.get(id) ?? id;

  return {
    ...state,
    exercises,
    sessions: sessions.map((session) => ({
      ...session,
      exercises: session.exercises.map((entry) => ({
        ...entry,
        id: fresh(entry.id),
        exerciseId: followExercise(entry.exerciseId),
        sets: entry.sets.map((set) => ({ ...set, id: fresh(set.id) })),
      })),
    })),
    activeSessionId:
      state.activeSessionId === null
        ? null
        : (sessionIds.get(state.activeSessionId) ?? state.activeSessionId),
    folders,
    templateWorkouts: state.templateWorkouts.map((workout) => ({
      ...workout,
      id: fresh(workout.id),
      folderId: folderIds.get(workout.folderId) ?? workout.folderId,
      exercises: workout.exercises.map((entry) => ({
        ...entry,
        id: fresh(entry.id),
        exerciseId: followExercise(entry.exerciseId),
        sets: entry.sets.map((set) => ({ ...set, id: fresh(set.id) })),
      })),
    })),
    bodyweightEntries: state.bodyweightEntries.map((entry) => ({
      ...entry,
      id: fresh(entry.id),
    })),
  };
}

export function migratePersistedState(
  persistedState: unknown,
  fromVersion: number,
): PersistedState {
  let migrated = sanitizePersistedState(persistedState);
  if (fromVersion < 2) migrated = rewriteIdsToUuids(migrated);
  return migrated;
}

type MaybePromise<T> = T | Promise<T>;

/** Run `next` on a value that may or may not be a promise, keeping sync adapters sync. */
function chain<T, U>(value: MaybePromise<T>, next: (value: T) => MaybePromise<U>): MaybePromise<U> {
  return value instanceof Promise ? value.then(next) : next(value);
}

function gather<T>(values: MaybePromise<T>[]): MaybePromise<T[]> {
  return values.some((value) => value instanceof Promise)
    ? Promise.all(values)
    : (values as T[]);
}

/** Storage that can lift its newer-version write guard for an explicit replace. */
export interface GuardedStorage<S> extends PersistStorage<S> {
  allowWrites?: () => void;
}

/** Why saving is off: a newer app version wrote the data, or it could not be read. */
export type WriteBlock = "newer-version" | "unreadable";

export interface VersionedStorageOptions {
  /** Called with the reason saving turns off, and with null when Replace data lifts it. */
  onWriteBlock?: (reason: WriteBlock | null) => void;
}

/** Keys of the entries one snapshot is split across; the main key keeps its name. */
export const deviceKey = (name: string) => `${name}.device`;
export const sessionsKey = (name: string, year: number) =>
  `${name}.sessions.${year}`;

/** Calendar year a workout started in, on the device's clock. */
export function sessionYear(session: Pick<Session, "startedAt">): number {
  return new Date(session.startedAt).getFullYear();
}

/** The four values that describe this phone, not the person's records. */
interface DeviceValues {
  activeSessionId: string | null;
  restEndsAt: number | null;
  accentId: string;
  roundedCorners: boolean;
}

type RecordValues = Omit<PersistedState, keyof DeviceValues | "sessions">;

/**
 * Version 3 saves the snapshot as separate entries: the records, the device
 * values, and one entry of sessions per year. A year entry is rewritten only
 * when one of its sessions changed, and the main entry is written last, so a
 * save cut short leaves the previous snapshot readable.
 */
export function createVersionedStorage(
  adapter: KeyValueStorage,
  options: VersionedStorageOptions = {},
): GuardedStorage<PersistedState> {
  // Writes stay off until the first read has finished: a change made before
  // saved data loaded would otherwise replace it. They also stay off when a
  // newer app version wrote the snapshot, or when saved entries could not be
  // read, so a downgrade or a failed read never overwrites what is on disk.
  let loaded = false;
  let blockWrites = false;

  const lastWritten = new Map<string, string>();
  const yearCache = new Map<number, { sessions: Session[]; json: string }>();
  let saving: Promise<void> | null = null;
  let waiting: { name: string; value: StorageValue<PersistedState> } | null = null;

  const remove = (name: string) => {
    try {
      const result = adapter.removeItem(name);
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      // The key is already unreadable or unavailable; nothing else to clear.
    }
  };

  const blockForNewerVersion = () => {
    blockWrites = true;
    options.onWriteBlock?.("newer-version");
  };

  const readEntry = (key: string): MaybePromise<unknown> =>
    chain(adapter.getItem(key), (raw) => {
      if (raw === null) throw new Error(`Missing saved entry ${key}`);
      return JSON.parse(raw) as unknown;
    });

  const readVersionThree = (
    name: string,
    main: Record<string, unknown>,
  ): MaybePromise<StorageValue<PersistedState>> => {
    const years = Array.isArray(main.sessionYears)
      ? main.sessionYears.filter(
          (year): year is number => typeof year === "number" && Number.isInteger(year),
        )
      : [];
    return chain(
      gather([
        readEntry(deviceKey(name)),
        ...years.map((year) => readEntry(sessionsKey(name, year))),
      ]),
      ([device, ...entries]) => {
        const sessions = entries.flatMap((entry, i) => {
          const list = isRecord(entry) ? entry.sessions : null;
          if (!Array.isArray(list)) throw new Error("Unreadable sessions entry");
          // Seed the dirty check so an unchanged year is not rewritten.
          yearCache.set(years[i], { sessions: [], json: JSON.stringify(entry) });
          return list as Session[];
        });
        const state = {
          ...(main.state as object),
          ...(isRecord(device) && isRecord(device.state) ? device.state : {}),
          sessions,
        } as unknown as PersistedState;
        return { state, version: STORAGE_VERSION };
      },
    );
  };

  const parse = (
    name: string,
    raw: string | null,
  ): MaybePromise<StorageValue<PersistedState> | null> => {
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
      blockForNewerVersion();
      return null;
    }
    lastWritten.set(name, raw);
    if (version > WHOLE_SNAPSHOT_VERSION) return readVersionThree(name, parsed);
    // Shape validation happens in mergePersistedState, so the raw payload can
    // cross the typed storage boundary without trusting its fields yet.
    return { state: parsed.state as unknown as PersistedState, version };
  };

  const write = (name: string, value: StorageValue<PersistedState>) => {
    const { sessions, ...rest } = value.state;
    const device: DeviceValues = {
      activeSessionId: rest.activeSessionId,
      restEndsAt: rest.restEndsAt,
      accentId: rest.accentId,
      roundedCorners: rest.roundedCorners,
    };
    const records: Partial<PersistedState> = { ...rest };
    for (const key of Object.keys(device)) {
      delete (records as Record<string, unknown>)[key];
    }

    const byYear = new Map<number, Session[]>();
    for (const session of sessions) {
      const year = sessionYear(session);
      const list = byYear.get(year);
      if (list) list.push(session);
      else byYear.set(year, [session]);
    }

    const writes: [string, string][] = [];
    const years = [...byYear.keys()].sort((a, b) => a - b);
    for (const year of years) {
      const list = byYear.get(year)!;
      const cached = yearCache.get(year);
      if (
        cached &&
        cached.sessions.length === list.length &&
        cached.sessions.every((session, i) => session === list[i])
      ) {
        continue;
      }
      const json = JSON.stringify({ version: STORAGE_VERSION, sessions: list });
      if (cached?.json !== json) writes.push([sessionsKey(name, year), json]);
      yearCache.set(year, { sessions: list, json });
    }
    writes.push([
      deviceKey(name),
      JSON.stringify({ version: STORAGE_VERSION, state: device }),
    ]);
    writes.push([
      name,
      JSON.stringify({
        version: STORAGE_VERSION,
        state: records as RecordValues,
        sessionYears: years,
      }),
    ]);
    return writes.filter(([key, json]) => lastWritten.get(key) !== json);
  };

  const runSave = (
    name: string,
    value: StorageValue<PersistedState>,
  ): MaybePromise<void> => {
    let pending: MaybePromise<void> = undefined;
    for (const [key, json] of write(name, value)) {
      pending = chain(pending, () =>
        chain(adapter.setItem(key, json), () => {
          lastWritten.set(key, json);
        }),
      );
    }
    return pending;
  };

  // Saves never overlap: an async adapter finishes one before the next
  // starts, and only the latest snapshot waits its turn.
  const save = (
    name: string,
    value: StorageValue<PersistedState>,
  ): void | Promise<void> => {
    if (!loaded || blockWrites) return undefined;
    if (saving) {
      waiting = { name, value };
      return saving;
    }
    try {
      const result = runSave(name, value);
      if (!(result instanceof Promise)) return undefined;
      const done: Promise<void> = result
        .catch(() => yearCache.clear())
        .then(() => {
          saving = null;
          const next = waiting;
          waiting = null;
          return next ? save(next.name, next.value) : undefined;
        });
      saving = done;
      return done;
    } catch {
      // Keep in-memory state usable; the next state change rewrites what failed.
      yearCache.clear();
      return undefined;
    }
  };

  return {
    // An explicit Replace data is the person's choice to discard what a newer
    // app version wrote, so the imported snapshot must be saved.
    allowWrites: () => {
      blockWrites = false;
      // A failed read never sets `loaded`; Replace data supplies the state to save.
      loaded = true;
      options.onWriteBlock?.(null);
    },
    getItem: (name) => {
      const failed = () => {
        blockWrites = true;
        options.onWriteBlock?.("unreadable");
        return null;
      };
      try {
        const result = chain(adapter.getItem(name), (raw) => parse(name, raw));
        if (result instanceof Promise) {
          return result.then(
            (value) => {
              loaded = true;
              return value;
            },
            failed,
          );
        }
        loaded = true;
        return result;
      } catch {
        return failed();
      }
    },
    setItem: save,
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

export interface DebouncedStorage<S> extends GuardedStorage<S> {
  /** Write the pending snapshot now, e.g. when the app goes to the background. */
  flush: () => void;
}

/**
 * Holds only the latest snapshot and writes it once `delayMs` after the last
 * change, so typing in a field does not rewrite the whole history on every
 * keystroke. Snapshots are immutable, so serializing at write time is safe.
 */
export function createDebouncedStorage<S>(
  inner: GuardedStorage<S>,
  delayMs = 500,
): DebouncedStorage<S> {
  let pending: { name: string; value: StorageValue<S> } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const flush = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
    if (pending === null) return;
    const { name, value } = pending;
    pending = null;
    void inner.setItem(name, value);
  };

  return {
    getItem: (name) => inner.getItem(name),
    setItem: (name, value) => {
      pending = { name, value };
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, delayMs);
    },
    removeItem: (name) => {
      if (pending?.name === name) {
        pending = null;
        if (timer !== null) clearTimeout(timer);
        timer = null;
      }
      return inner.removeItem(name);
    },
    allowWrites: () => inner.allowWrites?.(),
    flush,
  };
}
