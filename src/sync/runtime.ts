import { useSyncExternalStore } from "react";
import { getWriteBlock, subscribeWriteBlock } from "../storage-status";
import { supabase } from "../supabase";
import { deviceStorage } from "../storage";
import { useAppStore } from "../store";
import { createSyncEngine } from "./engine";
import type { SyncEngine, SyncStatus, SyncedState } from "./engine";
import { supabaseSyncClient } from "./supabase-client";

function storeHydrated(): Promise<void> {
  const { persist } = useAppStore;
  if (persist.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = persist.onFinishHydration(() => {
      stop();
      resolve();
    });
  });
}

/** The app's sync, or null in a build without Supabase and Clerk keys. */
export const syncEngine: SyncEngine | null = supabase
  ? createSyncEngine({
      store: {
        getState: () => useAppStore.getState() as SyncedState,
        setState: (patch) => useAppStore.setState(patch),
        subscribe: (listener) => useAppStore.subscribe(listener),
      },
      client: supabaseSyncClient(supabase as never),
      storage: deviceStorage,
      ready: storeHydrated,
      isBlocked: () => getWriteBlock() !== null,
    })
  : null;

if (syncEngine) {
  // Sync starts again as soon as saving does.
  subscribeWriteBlock(() => {
    if (getWriteBlock() === null) syncEngine.foreground();
  });
}

const OFF: SyncStatus = { phase: "off", lastSyncedAt: null, pending: 0, message: null };

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (listener) => syncEngine?.subscribe(listener) ?? (() => {}),
    () => syncEngine?.getStatus() ?? OFF,
    () => OFF,
  );
}
