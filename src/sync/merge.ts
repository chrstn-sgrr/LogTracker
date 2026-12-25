import { defaultPersistedState, sanitizePersistedState } from "../persistence";
import type { Trash } from "../persistence";
import type {
  BodyweightEntry,
  Exercise,
  ExerciseNote,
  Folder,
  Session,
  TemplateWorkout,
} from "../types";
import { COLLECTIONS, fromRow } from "./rows";
import type { Collection, StampedRecord, SyncRow } from "./rows";

/** The slice of the store the merge reads and writes. */
export interface RecordsState {
  exercises: Exercise[];
  sessions: Session[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];
  bodyweightEntries: BodyweightEntry[];
  exerciseNotes: ExerciseNote[];
  trash: Trash;
}

/** Epoch ms of each record's updatedAt, as the database now holds it. */
export type Accepted = Partial<Record<Collection, Record<string, number>>>;

/** Local copies of a collection, deleted ones included. */
export function recordsOf(
  state: RecordsState,
  collection: Collection,
): StampedRecord[] {
  const live = state[collection] as StampedRecord[];
  const trash = state.trash[collection] as StampedRecord[];
  return collection === "exercises"
    ? [...live.filter((e) => (e as Exercise).isCustom), ...trash]
    : [...live, ...trash];
}

/** Rows to records, dropping any the snapshot sanitizer rejects. */
export function recordsFromRows(
  collection: Collection,
  rows: SyncRow[],
): StampedRecord[] {
  const loose = rows
    .map((row) => fromRow(collection, row))
    .filter((record) => record !== null);
  const sanitized = sanitizePersistedState({
    ...defaultPersistedState(),
    [collection]: loose,
  });
  return sanitized[collection] as StampedRecord[];
}

/** Of two weigh-ins on one day the later edit survives; the other is marked deleted. */
function oneWeighInPerDay(
  state: RecordsState,
  now: number,
): Pick<RecordsState, "bodyweightEntries" | "trash"> | null {
  const best = new Map<string, BodyweightEntry>();
  for (const entry of state.bodyweightEntries) {
    const other = best.get(entry.date);
    if (
      !other ||
      entry.updatedAt > other.updatedAt ||
      (entry.updatedAt === other.updatedAt && entry.id > other.id)
    ) {
      best.set(entry.date, entry);
    }
  }
  if (best.size === state.bodyweightEntries.length) return null;
  const kept = new Set([...best.values()].map((entry) => entry.id));
  const marked = state.bodyweightEntries
    .filter((entry) => !kept.has(entry.id))
    .map((entry) => ({ ...entry, updatedAt: now, deletedAt: now }));
  return {
    bodyweightEntries: state.bodyweightEntries.filter((e) => kept.has(e.id)),
    trash: {
      ...state.trash,
      bodyweightEntries: [...state.trash.bodyweightEntries, ...marked],
    },
  };
}

/**
 * Keep the newer updatedAt per record; a tie keeps the local copy. Records are
 * stored as they came, without restamping, so the next upload does not echo a
 * download. Returns null when nothing changed, and which updatedAt each
 * downloaded record now stands at on this device.
 */
export function applyRemote(
  state: RecordsState,
  remote: Partial<Record<Collection, StampedRecord[]>>,
  now: number,
): { patch: Partial<RecordsState> | null; accepted: Accepted } {
  const accepted: Accepted = {};
  let patch: Partial<RecordsState> | null = null;
  let trash = state.trash;

  for (const collection of COLLECTIONS) {
    const incoming = remote[collection];
    if (!incoming || incoming.length === 0) continue;
    const local = new Map(
      recordsOf(state, collection).map((record) => [record.id, record]),
    );
    const taken = new Map<string, StampedRecord>();
    const marks: Record<string, number> = {};
    for (const record of incoming) {
      const own = local.get(record.id);
      if (!own || record.updatedAt > own.updatedAt) {
        taken.set(record.id, record);
        marks[record.id] = record.updatedAt;
      } else if (own.updatedAt === record.updatedAt) {
        marks[record.id] = record.updatedAt;
      }
    }
    accepted[collection] = marks;
    if (taken.size === 0) continue;

    const live = (state[collection] as StampedRecord[]).filter(
      (record) => !taken.has(record.id),
    );
    const dead = (trash[collection] as StampedRecord[]).filter(
      (record) => !taken.has(record.id),
    );
    for (const record of taken.values()) {
      (record.deletedAt === undefined ? live : dead).push(record);
    }
    if (collection === "sessions") {
      (live as Session[]).sort((a, b) => b.startedAt - a.startedAt);
    }
    patch = { ...(patch ?? {}), [collection]: live };
    trash = { ...trash, [collection]: dead };
    patch.trash = trash;
  }

  if (patch) {
    const dedupe = oneWeighInPerDay({ ...state, ...patch }, now);
    if (dedupe) patch = { ...patch, ...dedupe };
  }
  return { patch, accepted };
}
