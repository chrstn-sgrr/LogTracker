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
