import type { KeyValueStorage } from "../persistence";
import { COLLECTIONS } from "./rows";
import type { Collection } from "./rows";

/**
 * What this device knows about one account's cloud copy. It lives in its own
 * storage key so the version 3 snapshot stays as it is; losing it only means
 * the next sync re-reads and re-compares everything.
 */
export interface AccountSync {
  /** Newest server_updated_at read per table; null until the first pull. */
  cursors: Partial<Record<Collection | "settings", string>>;
  /** updatedAt of each record as last uploaded or downloaded. */
  synced: Record<Collection, Record<string, number>>;
  /**
   * Unit and warmup steps carry no timestamp in the snapshot, so the sync
   * stamps them: `sig` is the value last seen, `updatedAt` when it changed,
   * `synced` the updatedAt the cloud holds.
   */
  settings: { sig: string; updatedAt: number; synced: number | null } | null;
  lastSyncedAt: number | null;
}

/** The account whose sync last claimed this device. */
export interface DeviceSync {
  accountId: string | null;
}

export const DEVICE_KEY = "logtracker.sync.device";
export const accountKey = (userId: string) => `logtracker.sync.account.${userId}`;

export function emptyAccountSync(): AccountSync {
  return {
    cursors: {},
    synced: Object.fromEntries(
      COLLECTIONS.map((collection) => [collection, {}]),
    ) as AccountSync["synced"],
    settings: null,
    lastSyncedAt: null,
  };
}

function parse<T>(raw: string | null): T | null {
  if (raw === null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function loadAccountSync(
  storage: KeyValueStorage,
  userId: string,
): Promise<AccountSync> {
  const saved = parse<Partial<AccountSync>>(
    await storage.getItem(accountKey(userId)),
  );
  const fresh = emptyAccountSync();
  if (!saved || typeof saved !== "object") return fresh;
  return {
    cursors: saved.cursors ?? fresh.cursors,
    synced: Object.fromEntries(
      COLLECTIONS.map((c) => [c, saved.synced?.[c] ?? {}]),
    ) as AccountSync["synced"],
    settings: saved.settings ?? null,
    lastSyncedAt:
      typeof saved.lastSyncedAt === "number" ? saved.lastSyncedAt : null,
  };
}

export async function saveAccountSync(
  storage: KeyValueStorage,
  userId: string,
  state: AccountSync,
): Promise<void> {
  await storage.setItem(accountKey(userId), JSON.stringify(state));
}

export async function loadDeviceSync(
  storage: KeyValueStorage,
): Promise<DeviceSync> {
  const saved = parse<Partial<DeviceSync>>(await storage.getItem(DEVICE_KEY));
  return { accountId: typeof saved?.accountId === "string" ? saved.accountId : null };
}

export async function saveDeviceSync(
  storage: KeyValueStorage,
  state: DeviceSync,
): Promise<void> {
  await storage.setItem(DEVICE_KEY, JSON.stringify(state));
}
