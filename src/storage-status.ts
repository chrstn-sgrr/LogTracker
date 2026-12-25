import { useSyncExternalStore } from "react";
import type { WriteBlock } from "./persistence";

let blockReason: WriteBlock | null = null;
const listeners = new Set<() => void>();

/** Why this build is not saving, or null while it is. */
export function setWriteBlock(reason: WriteBlock | null) {
  if (blockReason === reason) return;
  blockReason = reason;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useWriteBlock(): WriteBlock | null {
  return useSyncExternalStore(
    subscribe,
    () => blockReason,
    () => null,
  );
}

export function getWriteBlock(): WriteBlock | null {
  return blockReason;
}

export function subscribeWriteBlock(listener: () => void) {
  return subscribe(listener);
}
