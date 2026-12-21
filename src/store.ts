import { useSyncExternalStore } from "react";
import { create } from "zustand";
import type { StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import type { PersistStorage } from "zustand/middleware";
import {
  DEFAULT_WARMUP_SCHEME,
  generateWarmups,
  heaviestWorkingSet,
} from "./domain";
import type { WarmupStep } from "./domain";
import {
  STORAGE_KEY,
  STORAGE_VERSION,
  createVersionedStorage,
  mergePersistedState,
  migratePersistedState,
  selectPersistedState,
} from "./persistence";
import type { PersistedState } from "./persistence";
import { createSeedExercises } from "./seed";
import { deviceStorage } from "./storage";
import { DEFAULT_ACCENT_ID, getAccentPreset } from "./theme";
import type {
  BodyweightEntry,
  Exercise,
  Folder,
  MuscleGroup,
  ReadinessCheckIn,
  Session,
  SessionExercise,
  SetEntry,
  SetType,
  TemplateExercise,
  TemplateSet,
  TemplateWorkout,
  Unit,
} from "./types";
import { uid } from "./uid";

function todayKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/** Rebuild warmup sets from the heaviest working set, preserving reps/done by order. */
function syncAutoWarmups(
  entry: SessionExercise,
  scheme: WarmupStep[],
): SessionExercise {
  if (!entry.autoWarmups) return entry;
  const heaviest = heaviestWorkingSet(entry.sets);
  if (!heaviest) return entry;
  const generated = generateWarmups(heaviest.weight, heaviest.unit, scheme);
  const oldWarmups = entry.sets.filter((s) => s.type === "warmup");
  const warmups: SetEntry[] = generated.map((g, i) => {
    const old = oldWarmups[i];
    return {
      id: old?.id ?? uid(),
      weight: g.weight,
      unit: g.unit,
      reps: old?.reps ?? 0,
      done: old?.done ?? false,
      type: "warmup",
      targetReps: g.targetReps,
    };
  });
  const working = entry.sets.filter((s) => s.type !== "warmup");
  return { ...entry, sets: [...warmups, ...working] };
}

export interface AppState {
  exercises: Exercise[];
  sessions: Session[];
  activeSessionId: string | null;
  unit: Unit;
  accentId: string;
  roundedCorners: boolean;
  warmupScheme: WarmupStep[];
  bodyweightEntries: BodyweightEntry[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];

  addCustomExercise: (
    name: string,
    muscleGroup: MuscleGroup,
    isMachine?: boolean,
  ) => void;
  startSession: (startedAt?: number) => string;
  addExerciseToSession: (sessionId: string, exerciseId: string) => void;
  removeExerciseFromSession: (sessionId: string, sessionExerciseId: string) => void;
  addSet: (
    sessionId: string,
    sessionExerciseId: string,
    type?: SetType,
  ) => void;
  updateSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: Partial<
      Pick<SetEntry, "weight" | "unit" | "reps" | "done" | "type" | "jointPain">
    >,
  ) => void;
  removeSet: (sessionId: string, sessionExerciseId: string, setId: string) => void;
  updateSessionExercise: (
    sessionId: string,
    sessionExerciseId: string,
    patch: Partial<
      Pick<
        SessionExercise,
        "machineBrand" | "notes" | "targetRepMin" | "targetRepMax" | "autoWarmups"
      >
    >,
  ) => void;
  setReadiness: (sessionId: string, readiness: ReadinessCheckIn) => void;
  finishSession: (sessionId: string) => void;
  discardSession: (sessionId: string) => void;
  setUnit: (unit: Unit) => void;
  setAccent: (id: string) => void;
  setRoundedCorners: (rounded: boolean) => void;
  setWarmupScheme: (scheme: WarmupStep[]) => void;
  logBodyweight: (weight: number, unit: Unit) => void;

  addFolder: (name: string) => string;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  addTemplateWorkout: (folderId: string, name: string) => string;
  renameTemplateWorkout: (id: string, name: string) => void;
  deleteTemplateWorkout: (id: string) => void;
  addExerciseToTemplate: (templateId: string, exerciseId: string) => void;
  removeExerciseFromTemplate: (templateId: string, templateExerciseId: string) => void;
  addSetToTemplate: (
    templateId: string,
    templateExerciseId: string,
    type?: SetType,
  ) => void;
  updateTemplateSet: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
    patch: Partial<Pick<TemplateSet, "weight" | "unit" | "type">>,
  ) => void;
  updateTemplateExercise: (
    templateId: string,
    templateExerciseId: string,
    patch: Partial<
      Pick<
        TemplateExercise,
        | "machineBrand"
        | "notes"
        | "repMin"
        | "repMax"
        | "restSeconds"
        | "autoWarmups"
      >
    >,
  ) => void;
  removeSetFromTemplate: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
  ) => void;
  startSessionFromTemplate: (templateId: string) => string;
}

const createAppState: StateCreator<AppState> = (set, get) => ({
  exercises: createSeedExercises(),
  sessions: [],
  activeSessionId: null,
  unit: "lb",
  accentId: DEFAULT_ACCENT_ID,
  roundedCorners: false,
  warmupScheme: DEFAULT_WARMUP_SCHEME.map((s) => ({ ...s })),
  bodyweightEntries: [],
  folders: [],
  templateWorkouts: [],

  addCustomExercise: (name, muscleGroup, isMachine) =>
    set((state) => ({
      exercises: [
        ...state.exercises,
        {
          id: uid(),
          name,
          muscleGroup,
          isCustom: true,
          isMachine: isMachine ?? false,
          createdAt: Date.now(),
        },
      ],
    })),

  startSession: (startedAt) => {
    const id = uid();
    const session: Session = {
      id,
      startedAt: startedAt ?? Date.now(),
      endedAt: null,
      exercises: [],
    };
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: id,
    }));
    return id;
  },

  addExerciseToSession: (sessionId, exerciseId) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: [
                ...session.exercises,
                { id: uid(), exerciseId, sets: [] },
              ],
            }
          : session,
      ),
    })),

  removeExerciseFromSession: (sessionId, sessionExerciseId) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: session.exercises.filter(
                (e) => e.id !== sessionExerciseId,
              ),
            }
          : session,
      ),
    })),

  addSet: (sessionId, sessionExerciseId, type) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: session.exercises.map((entry) =>
                entry.id === sessionExerciseId
                  ? {
                      ...entry,
                      sets: [
                        ...entry.sets,
                        {
                          id: uid(),
                          weight: 0,
                          unit: state.unit,
                          reps: 0,
                          done: false,
                          type: type ?? "working",
                        },
                      ],
                    }
                  : entry,
              ),
            }
          : session,
      ),
    })),

  updateSet: (sessionId, sessionExerciseId, setId, patch) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: session.exercises.map((entry) => {
                if (entry.id !== sessionExerciseId) return entry;
                const target = entry.sets.find((s) => s.id === setId);
                let next: SessionExercise = {
                  ...entry,
                  sets: entry.sets.map((s) =>
                    s.id === setId ? { ...s, ...patch } : s,
                  ),
                };
                const touchesWorking =
                  patch.weight !== undefined ||
                  patch.unit !== undefined ||
                  patch.type !== undefined;
                if (
                  entry.autoWarmups &&
                  touchesWorking &&
                  (target?.type !== "warmup" || patch.type !== undefined)
                ) {
                  next = syncAutoWarmups(next, state.warmupScheme);
                }
                return next;
              }),
            }
          : session,
      ),
    })),

  removeSet: (sessionId, sessionExerciseId, setId) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: session.exercises.map((entry) => {
                if (entry.id !== sessionExerciseId) return entry;
                const removed = entry.sets.find((s) => s.id === setId);
                const next: SessionExercise = {
                  ...entry,
                  sets: entry.sets.filter((s) => s.id !== setId),
                };
                return entry.autoWarmups && removed?.type !== "warmup"
                  ? syncAutoWarmups(next, state.warmupScheme)
                  : next;
              }),
            }
          : session,
      ),
    })),

  updateSessionExercise: (sessionId, sessionExerciseId, patch) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: session.exercises.map((entry) => {
                if (entry.id !== sessionExerciseId) return entry;
                let next: SessionExercise = { ...entry, ...patch };
                if (patch.autoWarmups && !entry.autoWarmups) {
                  next = syncAutoWarmups(next, state.warmupScheme);
                } else if (patch.autoWarmups === false && entry.autoWarmups) {
                  next = {
                    ...next,
                    sets: next.sets.map((s) =>
                      s.type === "warmup" ? { ...s, targetReps: undefined } : s,
                    ),
                  };
                }
                return next;
              }),
            }
          : session,
      ),
    })),

  setReadiness: (sessionId, readiness) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId ? { ...session, readiness } : session,
      ),
    })),

  finishSession: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? { ...session, endedAt: Date.now() }
          : session,
      ),
      activeSessionId:
        state.activeSessionId === sessionId ? null : state.activeSessionId,
    })),

  discardSession: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.filter((s) => s.id !== sessionId),
      activeSessionId:
        state.activeSessionId === sessionId ? null : state.activeSessionId,
    })),

  setUnit: (unit) => set({ unit }),

  setAccent: (id) => {
    if (getAccentPreset(id).id !== id) return;
    set({ accentId: id });
  },

  setRoundedCorners: (rounded) => set({ roundedCorners: rounded }),

  setWarmupScheme: (scheme) => set({ warmupScheme: scheme }),

  logBodyweight: (weight, unit) => {
    if (!Number.isFinite(weight) || weight <= 0) return;
    const date = todayKey();
    set((state) => {
      const existing = state.bodyweightEntries.find((e) => e.date === date);
      if (existing) {
        return {
          bodyweightEntries: state.bodyweightEntries.map((e) =>
            e.id === existing.id ? { ...e, weight, unit } : e,
          ),
        };
      }
      return {
        bodyweightEntries: [
          ...state.bodyweightEntries,
          { id: uid(), date, weight, unit },
        ],
      };
    });
  },

  addFolder: (name) => {
    const id = uid();
    set((state) => ({
      folders: [...state.folders, { id, name: name.trim() || "New folder", createdAt: Date.now() }],
    }));
    return id;
  },

  renameFolder: (id, name) =>
    set((state) => ({
      folders: state.folders.map((f) =>
        f.id === id ? { ...f, name: name.trim() || f.name } : f,
      ),
    })),

  deleteFolder: (id) =>
    set((state) => ({
      folders: state.folders.filter((f) => f.id !== id),
      templateWorkouts: state.templateWorkouts.filter((w) => w.folderId !== id),
    })),

  addTemplateWorkout: (folderId, name) => {
    const id = uid();
    set((state) => ({
      templateWorkouts: [
        ...state.templateWorkouts,
        {
          id,
          folderId,
          name: name.trim() || "New workout",
          exercises: [],
          createdAt: Date.now(),
        },
      ],
    }));
    return id;
  },

  renameTemplateWorkout: (id, name) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === id ? { ...w, name: name.trim() || w.name } : w,
      ),
    })),

  deleteTemplateWorkout: (id) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.filter((w) => w.id !== id),
    })),

  addExerciseToTemplate: (templateId, exerciseId) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === templateId
          ? {
              ...w,
              exercises: [
                ...w.exercises,
                {
                  id: uid(),
                  exerciseId,
                  sets: [{ id: uid(), weight: 0, unit: state.unit, type: "working" }],
                },
              ],
            }
          : w,
      ),
    })),

  removeExerciseFromTemplate: (templateId, templateExerciseId) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === templateId
          ? {
              ...w,
              exercises: w.exercises.filter((e) => e.id !== templateExerciseId),
            }
          : w,
      ),
    })),

  addSetToTemplate: (templateId, templateExerciseId, type) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === templateId
          ? {
              ...w,
              exercises: w.exercises.map((entry) =>
                entry.id === templateExerciseId
                  ? {
                      ...entry,
                      sets: [
                        ...entry.sets,
                        {
                          id: uid(),
                          weight: 0,
                          unit: state.unit,
                          type: type ?? "working",
                        },
                      ],
                    }
                  : entry,
              ),
            }
          : w,
      ),
    })),

  updateTemplateSet: (templateId, templateExerciseId, setId, patch) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === templateId
          ? {
              ...w,
              exercises: w.exercises.map((entry) =>
                entry.id === templateExerciseId
                  ? {
                      ...entry,
                      sets: entry.sets.map((s) =>
                        s.id === setId ? { ...s, ...patch } : s,
                      ),
                    }
                  : entry,
              ),
            }
          : w,
      ),
    })),

  updateTemplateExercise: (templateId, templateExerciseId, patch) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === templateId
          ? {
              ...w,
              exercises: w.exercises.map((entry) =>
                entry.id === templateExerciseId ? { ...entry, ...patch } : entry,
              ),
            }
          : w,
      ),
    })),

  removeSetFromTemplate: (templateId, templateExerciseId, setId) =>
    set((state) => ({
      templateWorkouts: state.templateWorkouts.map((w) =>
        w.id === templateId
          ? {
              ...w,
              exercises: w.exercises.map((entry) =>
                entry.id === templateExerciseId
                  ? {
                      ...entry,
                      sets: entry.sets.filter((s) => s.id !== setId),
                    }
                  : entry,
              ),
            }
          : w,
      ),
    })),

  startSessionFromTemplate: (templateId) => {
    const template = get().templateWorkouts.find((w) => w.id === templateId);
    const scheme = get().warmupScheme;
    const id = uid();
    const exercises: SessionExercise[] =
      template?.exercises.map((entry) => {
        const mapped: SessionExercise = {
          id: uid(),
          exerciseId: entry.exerciseId,
          machineBrand: entry.machineBrand ?? "",
          notes: entry.notes ?? "",
          targetRepMin:
            entry.repMin && entry.repMin > 0 ? entry.repMin : undefined,
          targetRepMax:
            entry.repMax && entry.repMax > 0 ? entry.repMax : undefined,
          restSeconds:
            entry.restSeconds && entry.restSeconds > 0
              ? entry.restSeconds
              : undefined,
          autoWarmups: entry.autoWarmups,
          sets: entry.sets.map((s) => ({
            id: uid(),
            weight: s.weight,
            unit: s.unit,
            reps: 0,
            done: false,
            type: s.type ?? "working",
          })),
        };
        return mapped.autoWarmups ? syncAutoWarmups(mapped, scheme) : mapped;
      }) ?? [];
    const session: Session = {
      id,
      startedAt: Date.now(),
      endedAt: null,
      exercises,
    };
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: id,
    }));
    return id;
  },
});

export function createAppStore(
  storage: PersistStorage<PersistedState> = createVersionedStorage(deviceStorage),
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
