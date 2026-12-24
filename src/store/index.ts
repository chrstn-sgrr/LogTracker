import { useSyncExternalStore } from "react";
import { create } from "zustand";
import type { StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import { DEFAULT_WARMUP_SCHEME } from "../domain";
import {
  STORAGE_KEY,
  STORAGE_VERSION,
  createDebouncedStorage,
  createVersionedStorage,
  emptyTrash,
  mergePersistedState,
  migratePersistedState,
  selectPersistedState,
} from "../persistence";
import type { GuardedStorage, PersistedState } from "../persistence";
import { stampChanges } from "../record-stamps";
import { setWriteBlock } from "../storage-status";
import { createSeedExercises } from "../seed";
import { deviceStorage } from "../storage";
import { DEFAULT_ACCENT_ID } from "../theme";
import { createLibrarySlice } from "./slices/library";
import { createRoutineSlice } from "./slices/routine";
import { createSessionSlice } from "./slices/session";
import { createSettingsSlice } from "./slices/settings";
import type { AppState } from "./state";

export type { AppSet, AppState } from "./state";

/** The persist middleware adds `persist` to the store api after this creator's types are fixed. */
type PersistApi = {
  persist?: { getOptions: () => { storage?: GuardedStorage<PersistedState> } };
};

const createAppState: StateCreator<AppState> = (rawSet, get, api) => {
  /** Every change gets its updatedAt stamps and delete marks in one place. */
  const set = ((partial, replace) =>
    rawSet(
      (state) => {
        const patch = typeof partial === "function" ? partial(state) : partial;
        return patch === null || typeof patch !== "object"
          ? patch
          : stampChanges(state, patch, Date.now());
      },
      replace as false | undefined,
    )) as typeof rawSet;

  return {
    replaceData: (data) => {
      (api as PersistApi).persist?.getOptions().storage?.allowWrites?.();
      rawSet((state) =>
        stampChanges(
          state,
          mergePersistedState(data, state),
          Date.now(),
          false,
        ),
      );
    },

    exercises: createSeedExercises(),
    sessions: [],
    activeSessionId: null,
    restEndsAt: null,
    unit: "lb",
    accentId: DEFAULT_ACCENT_ID,
    roundedCorners: false,
    warmupScheme: DEFAULT_WARMUP_SCHEME.map((s) => ({ ...s })),
    bodyweightEntries: [],
    folders: [],
    templateWorkouts: [],
    exerciseNotes: [],
    trash: emptyTrash(),
    ...createSessionSlice(set, get),
    ...createLibrarySlice(set, get),
    ...createRoutineSlice(set, get),
    ...createSettingsSlice(set, get),
  };
};

const SAVE_DELAY_MS = 500;
const deviceSaves = createDebouncedStorage(
  createVersionedStorage(deviceStorage, {
    onWriteBlock: setWriteBlock,
  }),
  SAVE_DELAY_MS,
);

/** Write any save still waiting on the debounce; call when the app backgrounds. */
export function flushPendingSaves() {
  deviceSaves.flush();
}

export function createAppStore(
  storage: GuardedStorage<PersistedState> = deviceSaves,
) {
  return create<AppState>()(
    persist(createAppState, {
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage,
      partialize: selectPersistedState,
      migrate: migratePersistedState,
      merge: mergePersistedState,
    }),
  );
}

export const useAppStore = createAppStore();

function subscribeToStoreHydration(onStoreChange: () => void) {
  if (useAppStore.persist.hasHydrated()) return () => {};
  return useAppStore.persist.onFinishHydration(onStoreChange);
}

function getStoreHydrated() {
  return useAppStore.persist.hasHydrated();
}

function getServerStoreHydrated() {
  return false;
}

/**
 * Dynamic route static shells render with the literal "[id]" param and show
 * the screen's not-found state. Returning false until the first client render
 * and persisted-state hydration keeps the first client render identical to
 * that shell, preventing hydration mismatches; the screen then reveals the
 * saved record, including seeded exercises that exist before hydration.
 */
export function useStoreHydrated() {
  return useSyncExternalStore(
    subscribeToStoreHydration,
    getStoreHydrated,
    getServerStoreHydrated,
  );
}
