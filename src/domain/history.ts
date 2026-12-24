import { isWarmupSet } from "./set-types";
import type { Session, SessionExercise, Unit } from "../types";
import { convertWeight } from "./sets";

/** Brands compare case-insensitively, ignoring extra whitespace. */
export function normalizeBrand(brand?: string): string {
  return (brand ?? "").trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Sessions by start time, newest first, whatever order the array holds them
 * in (an import or a sync can deliver any order). An array already in order
 * is returned as is, so the common case costs one pass.
 */
export function newestFirst<T extends { startedAt: number }>(
  sessions: T[],
): T[] {
  for (let i = 1; i < sessions.length; i += 1) {
    if (sessions[i].startedAt > sessions[i - 1].startedAt) {
      return sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
    }
  }
  return sessions;
}

/** The finished workout that started most recently. */
export function latestFinishedSession(
  sessions: Session[],
): Session | undefined {
  return newestFirst(sessions).find((s) => s.endedAt !== null);
}

/**
 * Per exercise and brand, the session exercises with at least one done set,
 * newest first. Built once per `sessions` array and reused by every lookup
 * until the array changes, so advice, records and last time stop rescanning
 * the whole history for each exercise.
 */
interface HistoryRecord {
  entry: SessionExercise;
  startedAt: number;
}

interface HistoryIndex {
  byKey: Map<string, HistoryRecord[]>;
}

const historyIndexes = new WeakMap<Session[], HistoryIndex>();

function historyKey(exerciseId: string, machineBrand?: string): string {
  return `${exerciseId}\u0000${normalizeBrand(machineBrand)}`;
}

function historyIndexFor(sessions: Session[]): HistoryIndex {
  const cached = historyIndexes.get(sessions);
  if (cached) return cached;
  const index: HistoryIndex = { byKey: new Map() };
  for (const session of newestFirst(sessions)) {
    for (const entry of session.exercises) {
      if (!entry.sets.some((set) => set.done)) continue;
      const key = historyKey(entry.exerciseId, entry.machineBrand);
      const record = { entry, startedAt: session.startedAt };
      const list = index.byKey.get(key);
      if (list) list.push(record);
      else index.byKey.set(key, [record]);
    }
  }
  historyIndexes.set(sessions, index);
  return index;
}

/**
 * Returns the most recent session exercise (with at least one done set;
 * an exercise that was only planned or skipped is not last time)
 * for `exerciseId` and `machineBrand`, optionally ignoring sessions
 * started at or after `beforeStartedAt` (used to exclude the session
 * currently being logged). Different brands progress separately;
 * brandless only matches brandless.
 */
export function lastPerformanceFor(
  exerciseId: string,
  sessions: Session[],
  beforeStartedAt?: number,
  machineBrand?: string,
): SessionExercise | null {
  const index = historyIndexFor(sessions);
  const list = index.byKey.get(historyKey(exerciseId, machineBrand));
  if (!list) return null;
  for (const record of list) {
    if (beforeStartedAt !== undefined && record.startedAt >= beforeStartedAt) {
      continue;
    }
    return record.entry;
  }
  return null;
}

/** Total volume (weight x reps) over completed working sets, converted to `unit`. */
export function sessionVolume(session: Session, unit: Unit): number {
  let volume = 0;
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (set.done && !isWarmupSet(set)) {
        volume += convertWeight(set.weight, set.unit, unit) * set.reps;
      }
    }
  }
  return volume;
}

/** Number of workouts that logged this exercise, for the delete warning. */
export function countSessionsUsing(
  sessions: Session[],
  exerciseId: string,
): number {
  return sessions.filter((s) =>
    s.exercises.some((e) => e.exerciseId === exerciseId),
  ).length;
}

/** When the routine day was last finished, or null if it never was. */
export function lastDoneAt(
  sessions: Session[],
  templateId: string,
): number | null {
  let latest: number | null = null;
  for (const s of sessions) {
    if (s.templateId !== templateId || s.endedAt === null || !hasDoneSet(s))
      continue;
    if (latest === null || s.endedAt > latest) latest = s.endedAt;
  }
  return latest;
}

/** Short relative day label for a routine day's last-done line. */
export function formatDaysAgo(
  timestamp: number,
  now: number = Date.now(),
): string {
  const startOfDay = (t: number) => {
    const d = new Date(t);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const days = Math.round(
    (startOfDay(now) - startOfDay(timestamp)) / 86_400_000,
  );
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/** Exercise ids in order of most recent use, newest first, each once. */
export function recentExerciseIds(
  sessions: Pick<Session, "startedAt" | "exercises">[],
  limit = 8,
): string[] {
  const seen = new Set<string>();
  const ordered = sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
  for (const session of ordered) {
    for (const entry of session.exercises) seen.add(entry.exerciseId);
    if (seen.size >= limit) break;
  }
  return [...seen].slice(0, limit);
}

/** Working sets done out of all working sets; warmups count toward neither. */
export function sessionSetCounts(session: Pick<Session, "exercises">): {
  done: number;
  total: number;
} {
  let done = 0;
  let total = 0;
  for (const entry of session.exercises) {
    for (const set of entry.sets) {
      if (isWarmupSet(set)) continue;
      total += 1;
      if (set.done) done += 1;
    }
  }
  return { done, total };
}

/** True when the workout has at least one done set; only those count as training. */
export function hasDoneSet(session: Pick<Session, "exercises">): boolean {
  return session.exercises.some((e) => e.sets.some((s) => s.done));
}
