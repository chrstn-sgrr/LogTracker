import { noteFor, syncAutoWarmups, withNote } from "../warmups";
import type { AppSet, AppState } from "../state";
import {
  adjustedRestEnd,
  insertSetAt,
  lastPerformanceFor,
  matchingPrevSet,
  moveItem,
} from "../../domain";
import { isTimedKind, setKindOf } from "../../set-kinds";
import {
  renumber,
  updateSession,
  updateSessionEntry,
} from "../../store-updates";
import type { Session, SessionExercise, SetEntry } from "../../types";
import { uid } from "../../uid";
/** The workout still open, so a second Start continues it instead of hiding it. */
function openSessionId(
  state: Pick<AppState, "sessions" | "activeSessionId">,
): string | null {
  const active = state.sessions.find(
    (s) => s.id === state.activeSessionId && s.endedAt === null,
  );
  return active?.id ?? null;
}

export function createSessionSlice(
  set: AppSet,
  get: () => AppState,
): Pick<
  AppState,
  | "startRest"
  | "adjustRest"
  | "clearRest"
  | "swapSessionExercise"
  | "startSession"
  | "addExerciseToSession"
  | "addExercisesToSession"
  | "moveExerciseInSession"
  | "removeExerciseFromSession"
  | "addSet"
  | "updateSet"
  | "removeSet"
  | "updateSessionExercise"
  | "setReadiness"
  | "finishSession"
  | "discardSession"
  | "editFinishedSet"
  | "addFinishedSet"
  | "removeFinishedSet"
  | "restoreSet"
  | "editFinishedTimes"
  | "deleteFinishedSession"
  | "startSessionFromTemplate"
> {
  return {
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
                  return {
                    ...blank,
                    assistance: prev.assistance ?? 0,
                    unit: prev.unit,
                  };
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
                swappedFromExerciseId:
                  planned === exerciseId ? undefined : planned,
                autoWarmups: kind === "weight_reps" ? entry.autoWarmups : false,
                sets,
              };
              if (isTimedKind(kind)) {
                next.targetRepMin = undefined;
                next.targetRepMax = undefined;
              }
              return next.autoWarmups
                ? syncAutoWarmups(next, state.warmupScheme)
                : next;
            },
          ),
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
                  ?.exercises.find((e) => e.id === sessionExerciseId)
                  ?.exerciseId ?? "",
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
                    : {
                        ...entry,
                        sets: entry.sets.filter((s) => s.id !== setId),
                      },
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
            notes:
              noteFor(get().exerciseNotes, entry.exerciseId) ??
              entry.notes ??
              "",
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
              ...(s.assistance !== undefined
                ? { assistance: s.assistance }
                : {}),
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
}
