export const PERSIST_ASKED_KEY = "logtracker.storagePersistAsked";

function readAskedFlag(): boolean {
  try {
    return (
      typeof window !== "undefined" &&
      window.localStorage?.getItem(PERSIST_ASKED_KEY) === "1"
    );
  } catch {
    return false;
  }
}

function writeAskedFlag(): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage?.setItem(PERSIST_ASKED_KEY, "1");
    }
  } catch {
    // Storage may be unavailable in restricted contexts; calling persist() is still safe.
  }
}

/**
 * Asks the browser to keep this site's storage under memory pressure.
 * Safe no-op on native and on browsers without StorageManager.persist().
 */
export function requestPersistentStorage(): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    typeof navigator.storage?.persist !== "function"
  ) {
    return Promise.resolve(false);
  }
  return Promise.resolve()
    .then(() => navigator.storage.persist())
    .catch(() => false);
}

/**
 * Requests persistent storage once per browser after a finished workout.
 * Uses a per-browser flag instead of session history so synced or imported
 * history on a new browser still triggers the request.
 */
export function requestPersistentStorageOnce(): Promise<boolean> {
  if (readAskedFlag()) {
    return Promise.resolve(false);
  }
  if (
    typeof navigator === "undefined" ||
    typeof navigator.storage?.persist !== "function"
  ) {
    return Promise.resolve(false);
  }
  writeAskedFlag();
  return requestPersistentStorage();
}
