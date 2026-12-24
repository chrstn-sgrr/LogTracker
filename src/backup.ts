import { STORAGE_VERSION, migratePersistedState } from "./persistence";
import type { PersistedState } from "./persistence";

export const BACKUP_APP = "logtracker";

/** `version` is the storage schema version the snapshot was saved under. */
export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  state: PersistedState;
}

export interface BackupSummary {
  workouts: number;
  inProgress: boolean;
  routineDays: number;
  folders: number;
  customExercises: number;
  bodyweightEntries: number;
  exportedAt: string | null;
}

export type BackupParse =
  | { ok: true; state: PersistedState; summary: BackupSummary }
  | { ok: false; error: string };

export function createBackup(state: PersistedState, now: Date): BackupFile {
  return {
    app: BACKUP_APP,
    version: STORAGE_VERSION,
    exportedAt: now.toISOString(),
    state,
  };
}

export function serializeBackup(state: PersistedState, now: Date): string {
  return JSON.stringify(createBackup(state, now), null, 2);
}

export function backupFileName(now: Date): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `logtracker-backup-${now.getFullYear()}-${month}-${day}.json`;
}

const live = <T extends { deletedAt?: number }>(records: T[]): T[] =>
  records.filter((record) => record.deletedAt === undefined);

export function summarizeBackup(
  state: PersistedState,
  exportedAt: string | null,
): BackupSummary {
  return {
    workouts: live(state.sessions).filter((s) => s.endedAt !== null).length,
    inProgress: state.activeSessionId !== null,
    routineDays: live(state.templateWorkouts).length,
    folders: live(state.folders).length,
    customExercises: live(state.exercises).length,
    bodyweightEntries: live(state.bodyweightEntries).length,
    exportedAt,
  };
}

/**
 * Validate a backup file's text with the same sanitizer saved data goes
 * through, so an import can never put the store in a shape a reload would
 * reject. Older versions run through the storage migrations.
 */
export function parseBackup(text: string): BackupParse {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "This file is not valid JSON." };
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    (parsed as { app?: unknown }).app !== BACKUP_APP
  ) {
    return { ok: false, error: "This file is not a LogTracker backup." };
  }
  const file = parsed as { version?: unknown; exportedAt?: unknown; state?: unknown };
  if (
    typeof file.version !== "number" ||
    !Number.isInteger(file.version) ||
    file.version < 0
  ) {
    return { ok: false, error: "This backup has no valid version." };
  }
  if (file.version > STORAGE_VERSION) {
    return {
      ok: false,
      error: "This backup was made by a newer version of LogTracker. Update the app and try again.",
    };
  }
  if (typeof file.state !== "object" || file.state === null) {
    return { ok: false, error: "This backup holds no data." };
  }
  const state = migratePersistedState(file.state, file.version);
  return {
    ok: true,
    state,
    summary: summarizeBackup(
      state,
      typeof file.exportedAt === "string" ? file.exportedAt : null,
    ),
  };
}
