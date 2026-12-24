import type { Session } from "./types";

export const BACKUP_REMINDER_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * True when the person has history and no export (JSON or CSV) in the last
 * 14 days. Before a first export the clock runs from the oldest finished
 * workout, so a new install is not nagged and an old one is.
 */
export function backupReminderDue(
  sessions: Session[],
  lastExportAt: number | null,
  now: number,
): boolean {
  const finished = sessions.filter(
    (s) => s.endedAt !== null && s.deletedAt === undefined,
  );
  if (finished.length === 0) return false;
  const since =
    lastExportAt ?? Math.min(...finished.map((s) => s.endedAt as number));
  return now - since >= BACKUP_REMINDER_DAYS * DAY_MS;
}
