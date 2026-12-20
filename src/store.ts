import { create } from "zustand";
import { createSeedExercises } from "./seed";
import { DEFAULT_ACCENT_ID, getAccentPreset } from "./theme";
import type {
  BodyweightEntry,
  Exercise,
  Folder,
  MuscleGroup,
  Session,
  SessionExercise,
  SetEntry,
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

interface AppState {
  exercises: Exercise[];
  sessions: Session[];
  activeSessionId: string | null;
  unit: Unit;
  accentId: string;
  roundedCorners: boolean;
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
  addSet: (sessionId: string, sessionExerciseId: string, warmup?: boolean) => void;
  updateSet: (
    sessionId: string,
    sessionExerciseId: string,
    setId: string,
    patch: Partial<Pick<SetEntry, "weight" | "unit" | "reps" | "done" | "warmup">>,
  ) => void;
  removeSet: (sessionId: string, sessionExerciseId: string, setId: string) => void;
  updateSessionExercise: (
    sessionId: string,
    sessionExerciseId: string,
    patch: Partial<
      Pick<SessionExercise, "machineBrand" | "notes" | "targetRepMin" | "targetRepMax">
    >,
  ) => void;
  finishSession: (sessionId: string) => void;
  discardSession: (sessionId: string) => void;
  setUnit: (unit: Unit) => void;
  setAccent: (id: string) => void;
  setRoundedCorners: (rounded: boolean) => void;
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
    warmup?: boolean,
  ) => void;
  updateTemplateSet: (
    templateId: string,
    templateExerciseId: string,
    setId: string,
    patch: Partial<Pick<TemplateSet, "weight" | "unit" | "warmup">>,
  ) => void;
  updateTemplateExercise: (
    templateId: string,
    templateExerciseId: string,
    patch: Partial<
      Pick<
        TemplateExercise,
        "machineBrand" | "notes" | "repMin" | "repMax" | "restSeconds"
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

export const useAppStore = create<AppState>((set, get) => ({
  exercises: createSeedExercises(),
  sessions: [],
  activeSessionId: null,
  unit: "lb",
  accentId: DEFAULT_ACCENT_ID,
  roundedCorners: false,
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

  addSet: (sessionId, sessionExerciseId, warmup) =>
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
                          warmup: warmup ?? false,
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

  updateSessionExercise: (sessionId, sessionExerciseId, patch) =>
    set((state) => ({
      sessions: state.sessions.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              exercises: session.exercises.map((entry) =>
                entry.id === sessionExerciseId ? { ...entry, ...patch } : entry,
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

  setAccent: (id) => {
    if (getAccentPreset(id).id !== id) return;
    set({ accentId: id });
  },

  setRoundedCorners: (rounded) => set({ roundedCorners: rounded }),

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
                  sets: [{ id: uid(), weight: 0, unit: state.unit }],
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

  addSetToTemplate: (templateId, templateExerciseId, warmup) =>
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
                          warmup: warmup ?? false,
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
    const id = uid();
    const session: Session = {
      id,
      startedAt: Date.now(),
      endedAt: null,
      exercises:
        template?.exercises.map((entry) => ({
          id: uid(),
          exerciseId: entry.exerciseId,
          machineBrand: entry.machineBrand ?? "",
          notes: entry.notes ?? "",
          targetRepMin: entry.repMin && entry.repMin > 0 ? entry.repMin : undefined,
          targetRepMax: entry.repMax && entry.repMax > 0 ? entry.repMax : undefined,
          restSeconds:
            entry.restSeconds && entry.restSeconds > 0 ? entry.restSeconds : undefined,
          sets: entry.sets.map((s) => ({
            id: uid(),
            weight: s.weight,
            unit: s.unit,
            reps: 0,
            done: false,
            warmup: s.warmup ?? false,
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
