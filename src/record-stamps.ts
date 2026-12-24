import type { Trash } from "./persistence";
import type {
  BodyweightEntry,
  Exercise,
  ExerciseNote,
  Folder,
  Session,
  TemplateWorkout,
} from "./types";

/** The collections whose records carry updatedAt and deletedAt. */
export interface StampedRecords {
  exercises: Exercise[];
  sessions: Session[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];
  bodyweightEntries: BodyweightEntry[];
  exerciseNotes: ExerciseNote[];
  trash: Trash;
}

type Collection = keyof Trash;
const COLLECTIONS: Collection[] = [
  "exercises",
  "sessions",
  "folders",
  "templateWorkouts",
  "bodyweightEntries",
  "exerciseNotes",
];

type Stamped = { id: string; updatedAt: number; deletedAt?: number };

/** What a delete mark keeps: enough to tell a sync the record is gone. */
function tombstone<T extends Stamped>(record: T, now: number): T {
  const marked = { ...record, updatedAt: now, deletedAt: now };
  if ("exercises" in marked) {
    (marked as { exercises: unknown[] }).exercises = [];
  }
  return marked;
}

/** Seeded exercises ship with the app and are never saved or marked. */
function isTracked(collection: Collection, record: Stamped): boolean {
  return collection !== "exercises" || (record as Exercise).isCustom;
}

/**
 * Turns a plain state change into one that carries sync fields. A record
 * whose object changed gets updatedAt = now; a record that disappeared from a
 * collection becomes a delete mark in `trash` instead of being forgotten. An
 * action only has to produce the new arrays, never touch updatedAt itself.
 *
 * `edits: false` is for replacing all data, where imported records keep the
 * updatedAt they came with and only the records that vanished are marked.
 */
export function stampChanges<S extends StampedRecords>(
  state: S,
  patch: Partial<S>,
  now: number,
  edits = true,
): Partial<S> {
  const result: Partial<S> = { ...patch };
  const trash: Trash = { ...(patch.trash ?? state.trash) };
  let trashChanged = patch.trash !== undefined;

  for (const collection of COLLECTIONS) {
    const next = patch[collection] as Stamped[] | undefined;
    if (!next) continue;
    const previous = state[collection] as Stamped[];
    if (next === previous) continue;

    const before = new Map(previous.map((record) => [record.id, record]));
    const after = new Set(next.map((record) => record.id));

    if (edits) {
      (result as Record<string, unknown>)[collection] = next.map((record) => {
        if (!isTracked(collection, record)) return record;
        const old = before.get(record.id);
        if (old === record) return record;
        if (old && record.updatedAt !== old.updatedAt) return record;
        if (!old && record.updatedAt !== undefined) return record;
        return { ...record, updatedAt: now };
      });
    }

    const gone = previous
      .filter((record) => !after.has(record.id) && isTracked(collection, record))
      .map((record) => tombstone(record, now));
    const kept = (trash[collection] as Stamped[]).filter(
      (record) => !after.has(record.id) && !gone.some((g) => g.id === record.id),
    );
    if (gone.length > 0 || kept.length !== trash[collection].length) {
      (trash as unknown as Record<string, Stamped[]>)[collection] = [...kept, ...gone];
      trashChanged = true;
    }
  }
  if (trashChanged) result.trash = trash;
  return result;
}
