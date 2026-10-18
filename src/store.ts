import { create } from "zustand";
import { createSeedExercises } from "./seed";
import type {
  Exercise,
  Folder,
  MuscleGroup,
  Session,
  SetEntry,
  TemplateSet,
  TemplateWorkout,
  Unit,
} from "./types";
import { uid } from "./uid";

interface AppState {
  exercises: Exercise[];
  sessions: Session[];
  activeSessionId: string | null;
  unit: Unit;
  restDurationSeconds: number;
  folders: Folder[];
  templateWorkouts: TemplateWorkout[];

  addCustomExercise: (name: string, muscleGroup: MuscleGroup) => void;
  startSession: (startedAt?: number) => string;
  addExerciseToSession: (sessionId: string, exerciseId: string) => void;
  removeExerciseFromSession: (sessionId: string, sessionExerciseId: string) => void;
  addSet: (sessionId: string, sessionExerciseId: string) => void;
  updateSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: Partial<Pick<SetEntry, "weight" | "unit" | "reps" | "done">>,
  ) => void;
  removeSet: (sessionId: string, sessionExerciseId: string, setId: string) => void;
  finishSession: (sessionId: string) => void;
  discardSession: (sessionId: string) => void;
  setUnit: (unit: Unit) => void;

  setRestDuration: (seconds: number) => void;
  addFolder: (name: string) => string;
  renameFolder: (id: string, name: string) => void;
  deleteFolder: (id: string) => void;
  addTemplateWorkout: (folderId: string, name: string) => string;
  renameTemplateWorkout: (id: string, name: string) => void;
  deleteTemplateWorkout: (id: string) => void;
  addExerciseToTemplate: (templateId: string, exerciseId: string) => void;
  removeExerciseFromTemplate: (templateId: string, templateExerciseId: string) => void;
  addSetToTemplate: (templateId: string, templateExerciseId: string) => void;
  updateTemplateSet: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
    patch: Partial<Pick<TemplateSet, "weight" | "unit" | "reps">>,
  ) => void;
  removeSetFromTemplate: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
  ) => void;
  startSessionFromTemplate: (templateId: string) => string;
}

export const useAppStore = create<AppState>((set, get) => ({
  exercises: createSeedExercises(),
  sessions: [],
  activeSessionId: null,
  unit: "lb",
  restDurationSeconds: 90,
  folders: [],
  templateWorkouts: [],

  addCustomExercise: (name, muscleGroup) =>
    set((state) => ({
      exercises: [
        ...state.exercises,
        {
          id: uid(),
          name,
          muscleGroup,
          isCustom: true,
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

  addSet: (sessionId, sessionExerciseId) =>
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
              exercises: session.exercises.map((entry) =>
                entry.id === sessionExerciseId
                  ? {
                      ...entry,
                      sets: entry.sets.map((s) =>
                        s.id === setId ? { ...s, ...patch } : s,
                      ),
                    }
                  : entry,
              ),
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
              exercises: session.exercises.map((entry) =>
                entry.id === sessionExerciseId
                  ? {
                      ...entry,
                      sets: entry.sets.filter((s) => s.id !== setId),
                    }
                  : entry,
              ),
            }
          : session,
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

  setRestDuration: (seconds) =>
    set({ restDurationSeconds: Math.min(300, Math.max(15, Math.round(seconds))) }),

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
                { id: uid(), exerciseId, sets: [] },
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

  addSetToTemplate: (templateId, templateExerciseId) =>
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
                          reps: 0,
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
    const id = uid();
    const session: Session = {
      id,
      startedAt: Date.now(),
      endedAt: null,
      exercises:
        template?.exercises.map((entry) => ({
          id: uid(),
          exerciseId: entry.exerciseId,
          sets: entry.sets.map((s) => ({
            id: uid(),
            weight: s.weight,
            unit: s.unit,
            reps: s.reps,
            done: false,
          })),
        })) ?? [],
    };
    set((state) => ({
      sessions: [session, ...state.sessions],
      activeSessionId: id,
    }));
    return id;
  },
}));
