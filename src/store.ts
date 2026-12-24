import { useSyncExternalStore } from "react";
import { create } from "zustand";
import type { StateCreator } from "zustand";
import { persist } from "zustand/middleware";
import {
  DEFAULT_WARMUP_SCHEME,
  adjustedRestEnd,
  generateWarmups,
  heaviestWorkingSet,
  insertSetAt,
  lastPerformanceFor,
  matchingPrevSet,
  moveItem,
} from "./domain";
import type { WarmupStep } from "./domain";
import {
  STORAGE_KEY,
  STORAGE_VERSION,
  createDebouncedStorage,
  createVersionedStorage,
  emptyTrash,
  mergePersistedState,
  migratePersistedState,
  selectPersistedState,
} from "./persistence";
import type { GuardedStorage, PersistedState, Trash } from "./persistence";
import { stampChanges } from "./record-stamps";
import { isTimedKind, setKindOf } from "./set-kinds";
import { STARTER_ROUTINES } from "./starter-routines";
import { setWriteBlock } from "./storage-status";
import { createSeedExercises } from "./seed";
import { deviceStorage } from "./storage";
import { DEFAULT_ACCENT_ID, getAccentPreset } from "./theme";
import type {
  BodyweightEntry,
  Exercise,
  ExerciseNote,
  ExerciseType,
  Folder,
  MuscleGroup,
  ReadinessCheckIn,
  Session,
  SessionExercise,
  SetEntry,
  SetType,
  SetValuePatch,
  TemplateExercise,
  TemplateSet,
  TemplateWorkout,
  Unit,
} from "./types";
import {
  renumber,
  renumberDays,
  updateSession,
  updateSessionEntry,
  updateTemplate,
  updateTemplateEntry,
} from "./store-updates";
import { uid } from "./uid";

function todayKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

/**
 * Rebuild warmup sets from the heaviest working set, preserving reps/done by
 * order. Warmups beyond the scheme's length are sets the person retyped as
 * warmup, so they are kept unless the scheme itself shrank (`dropExtra`).
 */
function syncAutoWarmups(
  entry: SessionExercise,
  scheme: WarmupStep[],
  dropExtra = false,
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
  const extras = dropExtra ? [] : oldWarmups.slice(generated.length);
  const working = entry.sets.filter((s) => s.type !== "warmup");
  return { ...entry, sets: [...warmups, ...extras, ...working] };
}

/** The note that follows an exercise everywhere, or undefined when none was written. */
function noteFor(notes: ExerciseNote[], exerciseId: string): string | undefined {
  return notes.find((n) => n.id === exerciseId)?.text;
}

/** The notes list with `text` saved for the exercise, added or changed. */
function withNote(
  notes: ExerciseNote[],
  exerciseId: string,
  text: string,
): ExerciseNote[] {
  const existing = notes.find((n) => n.id === exerciseId);
  if (existing?.text === text) return notes;
  return existing
    ? notes.map((n) => (n.id === exerciseId ? { ...n, text } : n))
    : [...notes, { id: exerciseId, text, updatedAt: Date.now() }];
}

/** The workout still open, so a second Start continues it instead of hiding it. */
function openSessionId(state: Pick<AppState, "sessions" | "activeSessionId">): string | null {
  const active = state.sessions.find(
    (s) => s.id === state.activeSessionId && s.endedAt === null,
  );
  return active?.id ?? null;
}

export interface AppState {
  exercises: Exercise[];
  sessions: Session[];
  activeSessionId: string | null;
  /** Epoch ms when the running rest ends; null when no rest is running. */
  restEndsAt: number | null;
  unit: Unit;
  accentId: string;
  roundedCorners: boolean;
  warmupScheme: WarmupStep[];
  bodyweightEntries: BodyweightEntry[];
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];
  /** One note per exercise, shown on it in every routine day and workout. */
  exerciseNotes: ExerciseNote[];
  /** Deleted records, kept out of every view and saved for a later sync. */
  trash: Trash;

  addCustomExercise: (
    name: string,
    muscleGroup: MuscleGroup,
    isMachine?: boolean,
    exerciseType?: ExerciseType,
  ) => void;
  /** Rename, regroup or retype a custom exercise; built-in exercises are left alone. */
  updateCustomExercise: (
    id: string,
    patch: {
      name?: string;
      muscleGroup?: MuscleGroup;
      exerciseType?: ExerciseType;
    },
  ) => void;
  /**
   * Set the note that follows an exercise into every routine day and
   * workout. An empty text clears it, which also hides older per-day notes.
   */
  setExerciseNote: (exerciseId: string, text: string) => void;
  /**
   * Replace an exercise in an open workout for today only. The routine day
   * keeps its planned exercise; the set count carries over, values start
   * from the new exercise's last time.
   */
  swapSessionExercise: (
    sessionId: string,
    sessionExerciseId: string,
    exerciseId: string,
  ) => void;
  /** Add a starter routine as a new routine folder; returns its id. */
  addStarterRoutine: (starterId: string) => string | null;
  /**
   * Delete a custom exercise. Workouts keep its entries under the saved name;
   * routine days drop it, since a day cannot be started from a missing exercise.
   */
  deleteCustomExercise: (id: string) => void;
  /** Start a rest that ends `seconds` from `now`, replacing any running one. */
  startRest: (seconds: number, now?: number) => void;
  /** Move the running rest's end by `deltaSeconds`; ends it when none is left. */
  adjustRest: (deltaSeconds: number, now?: number) => void;
  clearRest: () => void;
  startSession: (startedAt?: number) => string;
  addExerciseToSession: (sessionId: string, exerciseId: string) => void;
  removeExerciseFromSession: (sessionId: string, sessionExerciseId: string) => void;
  addExercisesToSession: (sessionId: string, exerciseIds: string[]) => void;
  moveExerciseInSession: (
    sessionId: string,
    sessionExerciseId: string,
    direction: -1 | 1,
  ) => void;
  addSet: (
    sessionId: string,
    sessionExerciseId: string,
    type?: SetType,
  ) => void;
  updateSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: SetValuePatch &
      Partial<Pick<SetEntry, "done" | "type" | "jointPain">>,
  ) => void;
  removeSet: (sessionId: string, sessionExerciseId: string, setId: string) => void;
  updateSessionExercise: (
    sessionId: string,
    sessionExerciseId: string,
    patch: Partial<
      Pick<
        SessionExercise,
        | "machineBrand"
        | "notes"
        | "targetRepMin"
        | "targetRepMax"
        | "restSeconds"
        | "autoWarmups"
      >
    >,
  ) => void;
  setReadiness: (sessionId: string, readiness: ReadinessCheckIn) => void;
  finishSession: (sessionId: string) => void;
  discardSession: (sessionId: string) => void;
  /** Fix a set of a finished workout, ticks included; unlike updateSet it never regenerates auto warmups. */
  editFinishedSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: SetValuePatch & Partial<Pick<SetEntry, "type" | "done">>,
  ) => void;
  /** Add an empty working set to an exercise of a finished workout. */
  addFinishedSet: (sessionId: string, sessionExerciseId: string) => void;
  /** Remove a set from a finished workout. */
  removeFinishedSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
  ) => void;
  /** Put a removed set back at its old place; auto warmups follow in an open workout. */
  restoreSet: (
    sessionId: string,
    sessionExerciseId: string,
    set: SetEntry,
    index: number,
  ) => void;
  /** Change a finished workout's start and end; an end before the start is ignored. */
  editFinishedTimes: (
    sessionId: string,
    startedAt: number,
    endedAt: number,
  ) => void;
  /** Delete a finished workout; an open one is left for discardSession. */
  deleteFinishedSession: (sessionId: string) => void;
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
  duplicateTemplateWorkout: (id: string) => string | null;
  /** Move a day one place up or down among the days of its routine. */
  moveTemplateWorkout: (id: string, direction: -1 | 1) => void;
  addExerciseToTemplate: (templateId: string, exerciseId: string) => void;
  removeExerciseFromTemplate: (templateId: string, templateExerciseId: string) => void;
  addExercisesToTemplate: (templateId: string, exerciseIds: string[]) => void;
  moveExerciseInTemplate: (
    templateId: string,
    templateExerciseId: string,
    direction: -1 | 1,
  ) => void;
  addSetToTemplate: (
    templateId: string,
    templateExerciseId: string,
    type?: SetType,
  ) => void;
  updateTemplateSet: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
    patch: Partial<
      Pick<
        TemplateSet,
        "weight" | "unit" | "type" | "seconds" | "distanceM" | "assistance"
      >
    >,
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
  /** Replace all saved data, e.g. from an imported backup. */
  replaceData: (data: PersistedState) => void;
}

/** The persist middleware adds `persist` to the store api after this creator's types are fixed. */
type PersistApi = {
  persist?: { getOptions: () => { storage?: GuardedStorage<PersistedState> } };
};

const createAppState: StateCreator<AppState> = (rawSet, get, api) => {
  /** Every change gets its updatedAt stamps and delete marks in one place. */
  const set = ((partial, replace) =>
    rawSet((state) => {
      const patch = typeof partial === "function" ? partial(state) : partial;
      return patch === null || typeof patch !== "object"
        ? patch
        : stampChanges(state, patch, Date.now());
    }, replace as false | undefined)) as typeof rawSet;

  return {
  replaceData: (data) => {
    (api as PersistApi).persist?.getOptions().storage?.allowWrites?.();
    rawSet((state) =>
      stampChanges(state, mergePersistedState(data, state), Date.now(), false),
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

  startRest: (seconds, now = Date.now()) =>
    set({ restEndsAt: now + seconds * 1000 }),

  adjustRest: (deltaSeconds, now = Date.now()) =>
    set((state) => ({
      restEndsAt:
        state.restEndsAt === null
          ? null
          : adjustedRestEnd(state.restEndsAt, deltaSeconds, now),
    })),

  clearRest: () => set({ restEndsAt: null }),

  addCustomExercise: (name, muscleGroup, isMachine, exerciseType) =>
    set((state) => ({
      exercises: [
        ...state.exercises,
        {
          id: uid(),
          name,
          muscleGroup,
          isCustom: true,
          isMachine: isMachine ?? false,
          ...(exerciseType && exerciseType !== "weight_reps" ? { exerciseType } : {}),
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
    })),

  updateCustomExercise: (id, patch) =>
    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.id !== id || !e.isCustom) return e;
        const name = patch.name?.trim();
        return {
          ...e,
          ...(name ? { name } : {}),
          ...(patch.muscleGroup ? { muscleGroup: patch.muscleGroup } : {}),
          ...(patch.exerciseType
            ? {
                exerciseType:
                  patch.exerciseType === "weight_reps" ? undefined : patch.exerciseType,
              }
            : {}),
        };
      }),
    })),

  setExerciseNote: (exerciseId, text) =>
    set((state) => {
      const exerciseNotes = withNote(state.exerciseNotes, exerciseId, text);
      return exerciseNotes === state.exerciseNotes ? {} : { exerciseNotes };
    }),

  swapSessionExercise: (sessionId, sessionExerciseId, exerciseId) =>
    set((state) => {
      const target = state.exercises.find((e) => e.id === exerciseId);
      const session = state.sessions.find((s) => s.id === sessionId);
      if (!target || !session || session.endedAt !== null) return {};
      return {
        sessions: updateSessionEntry(
          state.sessions,
          sessionId,
          sessionExerciseId,
          (entry) => {
            if (entry.exerciseId === exerciseId) return entry;
            const planned = entry.swappedFromExerciseId ?? entry.exerciseId;
            const kind = setKindOf(target);
            const working = entry.sets.filter((s) => s.type !== "warmup");
            const last = lastPerformanceFor(
              exerciseId,
              state.sessions,
              session.startedAt,
              "",
            );
            const fresh: SetEntry[] = Array.from(
              { length: Math.max(1, working.length) },
              (_, i) => ({
                id: uid(),
                weight: 0,
                unit: state.unit,
                reps: 0,
                done: false,
                type: working[i]?.type ?? "working",
              }),
            );
            const sets = fresh.map((blank, i) => {
              const prev = last ? matchingPrevSet(fresh, i, last.sets) : null;
              if (!prev) return blank;
              if (kind === "assisted_bodyweight") {
                return { ...blank, assistance: prev.assistance ?? 0, unit: prev.unit };
              }
              return kind === "weight_reps" || kind === "bodyweight_reps"
                ? { ...blank, weight: prev.weight, unit: prev.unit }
                : blank;
            });
            const next: SessionExercise = {
              ...entry,
              exerciseId,
              exerciseName: undefined,
              machineBrand: "",
              notes: noteFor(state.exerciseNotes, exerciseId) ?? "",
              swappedFromExerciseId: planned === exerciseId ? undefined : planned,
              autoWarmups: kind === "weight_reps" ? entry.autoWarmups : false,
              sets,
            };
            if (isTimedKind(kind)) {
              next.targetRepMin = undefined;
              next.targetRepMax = undefined;
            }
            return next.autoWarmups ? syncAutoWarmups(next, state.warmupScheme) : next;
          },
        ),
      };
    }),

  addStarterRoutine: (starterId) => {
    const starter = STARTER_ROUTINES.find((r) => r.id === starterId);
    if (!starter) return null;
    const folderId = uid();
    const now = Date.now();
    set((state) => {
      const known = new Set(state.exercises.map((e) => e.id));
      const days: TemplateWorkout[] = starter.days.map((day, position) => ({
        id: uid(),
        folderId,
        name: day.name,
        createdAt: now,
        updatedAt: now,
        position,
        exercises: day.exercises
          .filter((x) => known.has(`guide:${x.slug}`))
          .map((x, place) => ({
            id: uid(),
            exerciseId: `guide:${x.slug}`,
            position: place,
            ...(x.repMin ? { repMin: x.repMin } : {}),
            ...(x.repMax ? { repMax: x.repMax } : {}),
            notes: noteFor(state.exerciseNotes, `guide:${x.slug}`),
            sets: Array.from({ length: x.sets }, () => ({
              id: uid(),
              weight: 0,
              unit: state.unit,
              type: "working" as const,
              ...(x.seconds ? { seconds: x.seconds } : {}),
            })),
          })),
      }));
      return {
        folders: [
          ...state.folders,
          { id: folderId, name: starter.name, createdAt: now, updatedAt: now },
        ],
        templateWorkouts: [...state.templateWorkouts, ...days],
      };
    });
    return folderId;
  },

  deleteCustomExercise: (id) =>
    set((state) => {
      const target = state.exercises.find((e) => e.id === id);
      if (!target?.isCustom) return {};
      return {
        exercises: state.exercises.filter((e) => e.id !== id),
        sessions: state.sessions.map((session) =>
          session.exercises.some((e) => e.exerciseId === id)
            ? {
                ...session,
                exercises: session.exercises.map((e) =>
                  e.exerciseId === id ? { ...e, exerciseName: target.name } : e,
                ),
              }
            : session,
        ),
        templateWorkouts: state.templateWorkouts.map((w) =>
          w.exercises.some((e) => e.exerciseId === id)
            ? { ...w, exercises: w.exercises.filter((e) => e.exerciseId !== id) }
            : w,
        ),
        exerciseNotes: state.exerciseNotes.filter((n) => n.id !== id),
      };
    }),

  startSession: (startedAt) => {
    const open = openSessionId(get());
    if (open) return open;
    const id = uid();
    const session: Session = {
      id,
      startedAt: startedAt ?? Date.now(),
      endedAt: null,
      exercises: [],
      updatedAt: Date.now(),
    };
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: id,
    }));
    return id;
  },

  addExerciseToSession: (sessionId, exerciseId) =>
    get().addExercisesToSession(sessionId, [exerciseId]),

  addExercisesToSession: (sessionId, exerciseIds) =>
    set((state) => ({
      sessions: updateSession(state.sessions, sessionId, (session) => ({
        ...session,
        exercises: renumber([
          ...session.exercises,
          ...exerciseIds.map((exerciseId) => ({
            id: uid(),
            exerciseId,
            notes: noteFor(state.exerciseNotes, exerciseId),
            sets: [],
            position: 0,
          })),
        ]),
      })),
    })),

  moveExerciseInSession: (sessionId, sessionExerciseId, direction) =>
    set((state) => ({
      sessions: updateSession(state.sessions, sessionId, (session) => ({
        ...session,
        exercises: renumber(
          moveItem(session.exercises, sessionExerciseId, direction),
        ),
      })),
    })),

  removeExerciseFromSession: (sessionId, sessionExerciseId) =>
    set((state) => ({
      sessions: updateSession(state.sessions, sessionId, (session) => ({
        ...session,
        exercises: renumber(
          session.exercises.filter((e) => e.id !== sessionExerciseId),
        ),
      })),
    })),

  addSet: (sessionId, sessionExerciseId, type) =>
    set((state) => ({
      sessions: updateSessionEntry(
        state.sessions,
        sessionId,
        sessionExerciseId,
        (entry) => ({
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
        }),
      ),
    })),

  updateSet: (sessionId, sessionExerciseId, setId, patch) =>
    set((state) => ({
      sessions: updateSessionEntry(
        state.sessions,
        sessionId,
        sessionExerciseId,
        (entry) => {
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
        },
      ),
    })),

  removeSet: (sessionId, sessionExerciseId, setId) =>
    set((state) => ({
      sessions: updateSessionEntry(
        state.sessions,
        sessionId,
        sessionExerciseId,
        (entry) => {
          const removed = entry.sets.find((s) => s.id === setId);
          const next: SessionExercise = {
            ...entry,
            sets: entry.sets.filter((s) => s.id !== setId),
          };
          return entry.autoWarmups && removed?.type !== "warmup"
            ? syncAutoWarmups(next, state.warmupScheme)
            : next;
        },
      ),
    })),

  updateSessionExercise: (sessionId, sessionExerciseId, patch) =>
    set((state) => ({
      // A note typed on an open workout's card is the exercise's note, so it
      // shows up everywhere; fixing a finished workout's note only edits that record.
      ...(patch.notes !== undefined &&
      state.sessions.find((s) => s.id === sessionId)?.endedAt === null
        ? {
            exerciseNotes: withNote(
              state.exerciseNotes,
              state.sessions
                .find((s) => s.id === sessionId)
                ?.exercises.find((e) => e.id === sessionExerciseId)?.exerciseId ?? "",
              patch.notes,
            ),
          }
        : {}),
      sessions: updateSessionEntry(
        state.sessions,
        sessionId,
        sessionExerciseId,
        (entry) => {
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
        },
      ),
    })),

  setReadiness: (sessionId, readiness) =>
    set((state) => ({
      sessions: updateSession(state.sessions, sessionId, (session) => ({
        ...session,
        readiness,
      })),
    })),

  finishSession: (sessionId) =>
    set((state) => ({
      sessions: updateSession(state.sessions, sessionId, (session) => ({
        ...session,
        endedAt: Date.now(),
      })),
      activeSessionId:
        state.activeSessionId === sessionId ? null : state.activeSessionId,
      restEndsAt:
        state.activeSessionId === sessionId ? null : state.restEndsAt,
    })),

  discardSession: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.filter((s) => s.id !== sessionId),
      activeSessionId:
        state.activeSessionId === sessionId ? null : state.activeSessionId,
      restEndsAt:
        state.activeSessionId === sessionId ? null : state.restEndsAt,
    })),

  editFinishedSet: (sessionId, sessionExerciseId, setId, patch) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id !== sessionId || session.endedAt === null
          ? session
          : {
              ...session,
              exercises: session.exercises.map((entry) =>
                entry.id !== sessionExerciseId
                  ? entry
                  : {
                      ...entry,
                      sets: entry.sets.map((s) =>
                        s.id === setId ? { ...s, ...patch } : s,
                      ),
                    },
              ),
            },
      ),
    })),

  addFinishedSet: (sessionId, sessionExerciseId) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id !== sessionId || session.endedAt === null
          ? session
          : {
              ...session,
              exercises: session.exercises.map((entry) =>
                entry.id !== sessionExerciseId
                  ? entry
                  : {
                      ...entry,
                      sets: [
                        ...entry.sets,
                        {
                          id: uid(),
                          weight: 0,
                          unit: state.unit,
                          reps: 0,
                          done: false,
                          type: "working" as const,
                        },
                      ],
                    },
              ),
            },
      ),
    })),

  removeFinishedSet: (sessionId, sessionExerciseId, setId) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id !== sessionId || session.endedAt === null
          ? session
          : {
              ...session,
              exercises: session.exercises.map((entry) =>
                entry.id !== sessionExerciseId
                  ? entry
                  : { ...entry, sets: entry.sets.filter((s) => s.id !== setId) },
              ),
            },
      ),
    })),

  restoreSet: (sessionId, sessionExerciseId, restored, index) =>
    set((state) => ({
      sessions: updateSessionEntry(
        state.sessions,
        sessionId,
        sessionExerciseId,
        (entry) => {
          if (entry.sets.some((s) => s.id === restored.id)) return entry;
          const next: SessionExercise = {
            ...entry,
            sets: insertSetAt(entry.sets, restored, index),
          };
          const open =
            state.sessions.find((s) => s.id === sessionId)?.endedAt === null;
          return open && entry.autoWarmups && restored.type !== "warmup"
            ? syncAutoWarmups(next, state.warmupScheme)
            : next;
        },
      ),
    })),

  editFinishedTimes: (sessionId, startedAt, endedAt) =>
    set((state) => {
      if (
        !Number.isFinite(startedAt) ||
        !Number.isFinite(endedAt) ||
        endedAt < startedAt
      ) {
        return {};
      }
      const target = state.sessions.find((s) => s.id === sessionId);
      if (!target || target.endedAt === null) return {};
      // Sessions are kept newest-first by start; a moved start must move the session too.
      return {
        sessions: state.sessions
          .map((s) => (s.id === sessionId ? { ...s, startedAt, endedAt } : s))
          .sort((a, b) => b.startedAt - a.startedAt),
      };
    }),

  deleteFinishedSession: (sessionId) =>
    set((state) => ({
      sessions: state.sessions.filter(
        (s) => s.id !== sessionId || s.endedAt === null,
      ),
    })),

  setUnit: (unit) => set({ unit }),

  setAccent: (id) => {
    if (getAccentPreset(id).id !== id) return;
    set({ accentId: id });
  },

  setRoundedCorners: (rounded) => set({ roundedCorners: rounded }),

  setWarmupScheme: (scheme) =>
    set((state) => ({
      warmupScheme: scheme,
      sessions: state.sessions.map((session) =>
        session.id === state.activeSessionId
          ? {
              ...session,
              exercises: session.exercises.map((e) =>
                syncAutoWarmups(e, scheme, true),
              ),
            }
          : session,
      ),
    })),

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
          { id: uid(), date, weight, unit, updatedAt: Date.now() },
        ],
      };
    });
  },

  addFolder: (name) => {
    const id = uid();
    set((state) => ({
      folders: [
        ...state.folders,
        {
          id,
          name: name.trim() || "New folder",
          createdAt: Date.now(),
          updatedAt: Date.now(),
        },
      ],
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
          updatedAt: Date.now(),
          position: state.templateWorkouts.filter((w) => w.folderId === folderId)
            .length,
        },
      ],
    }));
    return id;
  },

  renameTemplateWorkout: (id, name) =>
    set((state) => ({
      templateWorkouts: updateTemplate(state.templateWorkouts, id, (w) => ({
        ...w,
        name: name.trim() || w.name,
      })),
    })),

  deleteTemplateWorkout: (id) =>
    set((state) => ({
      templateWorkouts: renumberDays(
        state.templateWorkouts.filter((w) => w.id !== id),
      ),
    })),

  duplicateTemplateWorkout: (id) => {
    const source = get().templateWorkouts.find((w) => w.id === id);
    if (!source) return null;
    const copyId = uid();
    const copy: TemplateWorkout = {
      ...source,
      id: copyId,
      name: `${source.name} copy`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      exercises: source.exercises.map((entry) => ({
        ...entry,
        id: uid(),
        sets: entry.sets.map((s) => ({ ...s, id: uid() })),
      })),
    };
    set((state) => {
      const at = state.templateWorkouts.findIndex((w) => w.id === id);
      const next = [...state.templateWorkouts];
      next.splice(at + 1, 0, copy);
      return { templateWorkouts: renumberDays(next) };
    });
    return copyId;
  },

  moveTemplateWorkout: (id, direction) =>
    set((state) => {
      const moving = state.templateWorkouts.find((w) => w.id === id);
      if (!moving) return {};
      const siblings = state.templateWorkouts.filter(
        (w) => w.folderId === moving.folderId,
      );
      const from = siblings.findIndex((w) => w.id === id);
      const swapWith = siblings[from + direction];
      if (!swapWith) return {};
      return {
        templateWorkouts: renumberDays(
          state.templateWorkouts.map((w) =>
            w.id === id ? swapWith : w.id === swapWith.id ? moving : w,
          ),
        ),
      };
    }),

  addExerciseToTemplate: (templateId, exerciseId) =>
    get().addExercisesToTemplate(templateId, [exerciseId]),

  addExercisesToTemplate: (templateId, exerciseIds) =>
    set((state) => ({
      templateWorkouts: updateTemplate(
        state.templateWorkouts,
        templateId,
        (w) => ({
          ...w,
          exercises: renumber([
            ...w.exercises,
            ...exerciseIds.map((exerciseId) => ({
              id: uid(),
              exerciseId,
              notes: noteFor(state.exerciseNotes, exerciseId),
              sets: [{ id: uid(), weight: 0, unit: state.unit, type: "working" as const }],
              position: 0,
            })),
          ]),
        }),
      ),
    })),

  moveExerciseInTemplate: (templateId, templateExerciseId, direction) =>
    set((state) => ({
      templateWorkouts: updateTemplate(
        state.templateWorkouts,
        templateId,
        (w) => ({
          ...w,
          exercises: renumber(
            moveItem(w.exercises, templateExerciseId, direction),
          ),
        }),
      ),
    })),

  removeExerciseFromTemplate: (templateId, templateExerciseId) =>
    set((state) => ({
      templateWorkouts: updateTemplate(
        state.templateWorkouts,
        templateId,
        (w) => ({
          ...w,
          exercises: renumber(
            w.exercises.filter((e) => e.id !== templateExerciseId),
          ),
        }),
      ),
    })),

  addSetToTemplate: (templateId, templateExerciseId, type) =>
    set((state) => ({
      templateWorkouts: updateTemplateEntry(
        state.templateWorkouts,
        templateId,
        templateExerciseId,
        (entry) => ({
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
        }),
      ),
    })),

  updateTemplateSet: (templateId, templateExerciseId, setId, patch) =>
    set((state) => ({
      templateWorkouts: updateTemplateEntry(
        state.templateWorkouts,
        templateId,
        templateExerciseId,
        (entry) => ({
          ...entry,
          sets: entry.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        }),
      ),
    })),

  updateTemplateExercise: (templateId, templateExerciseId, patch) =>
    set((state) => ({
      ...(patch.notes !== undefined
        ? {
            exerciseNotes: withNote(
              state.exerciseNotes,
              state.templateWorkouts
                .find((w) => w.id === templateId)
                ?.exercises.find((e) => e.id === templateExerciseId)?.exerciseId ?? "",
              patch.notes,
            ),
          }
        : {}),
      templateWorkouts: updateTemplateEntry(
        state.templateWorkouts,
        templateId,
        templateExerciseId,
        (entry) => ({ ...entry, ...patch }),
      ),
    })),

  removeSetFromTemplate: (templateId, templateExerciseId, setId) =>
    set((state) => ({
      templateWorkouts: updateTemplateEntry(
        state.templateWorkouts,
        templateId,
        templateExerciseId,
        (entry) => ({
          ...entry,
          sets: entry.sets.filter((s) => s.id !== setId),
        }),
      ),
    })),

  startSessionFromTemplate: (templateId) => {
    const open = openSessionId(get());
    if (open) return open;
    const template = get().templateWorkouts.find((w) => w.id === templateId);
    const scheme = get().warmupScheme;
    const sessions = get().sessions;
    const id = uid();
    const exercises: SessionExercise[] =
      template?.exercises.map((entry, position) => {
        const mapped: SessionExercise = {
          position,
          id: uid(),
          exerciseId: entry.exerciseId,
          machineBrand: entry.machineBrand ?? "",
          // The exercise's own note wins over the one saved on this day.
          notes: noteFor(get().exerciseNotes, entry.exerciseId) ?? entry.notes ?? "",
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
            ...(s.seconds ? { seconds: s.seconds } : {}),
            ...(s.distanceM ? { distanceM: s.distanceM } : {}),
            ...(s.assistance !== undefined ? { assistance: s.assistance } : {}),
          })),
        };
        // Last time's weights win; the routine's weights only seed a first time
        // or a set last time did not have.
        const last = lastPerformanceFor(
          entry.exerciseId,
          sessions,
          undefined,
          mapped.machineBrand,
        );
        if (last) {
          mapped.sets = mapped.sets.map((set, i) => {
            const prev = matchingPrevSet(mapped.sets, i, last.sets);
            if (prev && (prev.assistance ?? 0) > 0) {
              return { ...set, assistance: prev.assistance, unit: prev.unit };
            }
            return prev && prev.weight > 0
              ? { ...set, weight: prev.weight, unit: prev.unit }
              : set;
          });
        }
        return mapped.autoWarmups ? syncAutoWarmups(mapped, scheme) : mapped;
      }) ?? [];
    const session: Session = {
      id,
      startedAt: Date.now(),
      endedAt: null,
      exercises,
      templateId: template?.id,
      dayName: template?.name,
      updatedAt: Date.now(),
    };
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: id,
    }));
    return id;
  },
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
