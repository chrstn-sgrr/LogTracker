import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { deviceStorage } from "./storage";

export const EXPORT_STATUS_KEY = "logtracker.export";

interface ExportStatus {
  /** Epoch ms of the last JSON or CSV export from this device; null before the first. */
  lastExportAt: number | null;
  markExported: (at: number) => void;
}

/**
 * Kept in its own entry, not in the app snapshot: a backup file must not
 * carry this device's export date to the device that restores it.
 */
export const useExportStatus = create<ExportStatus>()(
  persist(
    (set) => ({
      lastExportAt: null,
      markExported: (at) => set({ lastExportAt: at }),
    }),
    {
      name: EXPORT_STATUS_KEY,
      storage: createJSONStorage(() => deviceStorage),
      partialize: (state) => ({ lastExportAt: state.lastExportAt }),
    },
  ),
);

function subscribeToHydration(onChange: () => void) {
  if (useExportStatus.persist.hasHydrated()) return () => {};
  return useExportStatus.persist.onFinishHydration(onChange);
}

/** False until the saved date is read, so a reminder never flashes for an export already made. */
export function useExportStatusReady(): boolean {
  return useSyncExternalStore(
    subscribeToHydration,
    () => useExportStatus.persist.hasHydrated(),
    () => false,
  );
}
