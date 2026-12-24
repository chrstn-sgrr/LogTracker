import { useSyncExternalStore } from "react";

let newerVersionBlocked = false;
const listeners = new Set<() => void>();

/** True while saved data from a newer app version keeps this build from saving. */
export function setNewerVersionBlocked(blocked: boolean) {
  if (newerVersionBlocked === blocked) return;
  newerVersionBlocked = blocked;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useNewerVersionBlocked(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => newerVersionBlocked,
    () => false,
  );
}
