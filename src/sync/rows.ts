import { isUuid } from "../persistence";
import type { Trash } from "../persistence";
import type {
  BodyweightEntry,
  Exercise,
  ExerciseNote,
  Folder,
  Session,
  TemplateWorkout,
} from "../types";

/** The synced record types; they share their names with the store's trash. */
export type Collection = keyof Trash;

export const COLLECTIONS: Collection[] = [
  "sessions",
  "folders",
  "templateWorkouts",
  "exercises",
  "exerciseNotes",
  "bodyweightEntries",
];

export type SyncTable =
  | "sessions"
  | "routine_folders"
  | "routine_days"
  | "custom_exercises"
  | "exercise_notes"
  | "bodyweight_entries"
  | "user_settings";

export const TABLE: Record<Collection, SyncTable> = {
  sessions: "sessions",
  folders: "routine_folders",
  templateWorkouts: "routine_days",
  exercises: "custom_exercises",
  exerciseNotes: "exercise_notes",
  bodyweightEntries: "bodyweight_entries",
};

export type SyncRow = Record<string, unknown>;

/** A record of any collection: what the sync reads without knowing its type. */
export interface StampedRecord {
  id: string;
  updatedAt: number;
  deletedAt?: number;
}

// Column limits from the migration's checks; a longer value would make the
// database refuse the whole row, so it is cut instead.
const NAME_MAX = 200;
const NOTE_MAX = 2000;

const iso = (ms: number) => new Date(ms).toISOString();
const optionalIso = (ms: number | undefined) =>
  ms === undefined ? null : iso(ms);
const parseMs = (value: unknown) =>
  typeof value === "string" ? Date.parse(value) : NaN;
const optionalMs = (value: unknown): number | undefined => {
  const ms = parseMs(value);
  return Number.isFinite(ms) ? ms : undefined;
};

/**
 * Whether a record leaves the device. Built-in exercises ship with the app and
 * an open workout moves nowhere until it is finished; a record whose ids the
 * database cannot hold (it needs uuids) stays local.
 */
export function isUploadable(
  collection: Collection,
  record: StampedRecord,
): boolean {
  switch (collection) {
    case "exercises":
      return (record as Exercise).isCustom && isUuid(record.id);
    case "sessions": {
      const session = record as Session;
      return isUuid(session.id) && session.endedAt !== null;
    }
    case "templateWorkouts":
      return (
        isUuid(record.id) && isUuid((record as TemplateWorkout).folderId)
      );
    case "exerciseNotes":
      return record.id.length > 0;
    default:
      return isUuid(record.id);
  }
}

/** The column that identifies a record within its owner. */
export function keyColumn(collection: Collection): string {
  return collection === "exerciseNotes" ? "exercise_id" : "id";
}

export function toRow(collection: Collection, record: StampedRecord): SyncRow {
  const stamps = {
    updated_at: iso(record.updatedAt),
    deleted_at: optionalIso(record.deletedAt),
  };
  switch (collection) {
    case "sessions": {
      const s = record as Session;
      return {
        id: s.id,
        started_at: iso(s.startedAt),
        ended_at: s.endedAt === null ? null : iso(s.endedAt),
        template_id: s.templateId && isUuid(s.templateId) ? s.templateId : null,
        day_name: s.dayName ? s.dayName.slice(0, NAME_MAX) : null,
        readiness: s.readiness ?? null,
        exercises: s.exercises,
        ...stamps,
      };
    }
    case "folders": {
      const f = record as Folder;
      return {
        id: f.id,
        name: f.name.slice(0, NAME_MAX) || "Routine",
        created_at: iso(f.createdAt),
        ...stamps,
      };
    }
    case "templateWorkouts": {
      const t = record as TemplateWorkout;
      return {
        id: t.id,
        folder_id: t.folderId,
        name: t.name.slice(0, NAME_MAX) || "Day",
        position: t.position,
        exercises: t.exercises,
        created_at: iso(t.createdAt),
        ...stamps,
      };
    }
    case "exercises": {
      const e = record as Exercise;
      return {
        id: e.id,
        name: e.name.slice(0, NAME_MAX),
        muscle_group: e.muscleGroup,
        is_machine: e.isMachine ?? false,
        exercise_type: e.exerciseType ?? "weight_reps",
        created_at: iso(e.createdAt),
        ...stamps,
      };
    }
    case "exerciseNotes": {
      const n = record as ExerciseNote;
      return {
        exercise_id: n.id.slice(0, NAME_MAX),
        body: n.text.slice(0, NOTE_MAX),
        ...stamps,
      };
    }
    case "bodyweightEntries": {
      const b = record as BodyweightEntry;
      return {
        id: b.id,
        day: b.date,
        weight: b.weight,
        unit: b.unit,
        ...stamps,
      };
    }
  }
}

/**
 * A downloaded row as a loose record. It still goes through the snapshot's
 * sanitizer before it reaches the store, so a malformed row costs only itself.
 */
export function fromRow(
  collection: Collection,
  row: SyncRow,
): Record<string, unknown> | null {
  const updatedAt = parseMs(row.updated_at);
  if (!Number.isFinite(updatedAt)) return null;
  const deletedAt = optionalMs(row.deleted_at);
  const stamps = { updatedAt, ...(deletedAt === undefined ? {} : { deletedAt }) };
  const createdAt = optionalMs(row.created_at);
  switch (collection) {
    case "sessions": {
      const startedAt = optionalMs(row.started_at);
      if (startedAt === undefined) return null;
      const endedAt = optionalMs(row.ended_at);
      return {
        id: row.id,
        startedAt,
        endedAt: endedAt ?? null,
        exercises: row.exercises,
        ...(typeof row.template_id === "string"
          ? { templateId: row.template_id }
          : {}),
        ...(typeof row.day_name === "string" ? { dayName: row.day_name } : {}),
        ...(row.readiness ? { readiness: row.readiness } : {}),
        ...stamps,
      };
    }
    case "folders":
      return { id: row.id, name: row.name, createdAt, ...stamps };
    case "templateWorkouts":
      return {
        id: row.id,
        folderId: row.folder_id,
        name: row.name,
        position: row.position,
        exercises: row.exercises,
        createdAt,
        ...stamps,
      };
    case "exercises":
      return {
        id: row.id,
        name: row.name,
        muscleGroup: row.muscle_group,
        isCustom: true,
        isMachine: row.is_machine === true,
        ...(row.exercise_type && row.exercise_type !== "weight_reps"
          ? { exerciseType: row.exercise_type }
          : {}),
        createdAt,
        ...stamps,
      };
    case "exerciseNotes":
      return { id: row.exercise_id, text: row.body, ...stamps };
    case "bodyweightEntries":
      return {
        id: row.id,
        date: row.day,
        weight: Number(row.weight),
        unit: row.unit,
        ...stamps,
      };
  }
}
