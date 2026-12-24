import { withNote } from "../warmups";
import type { AppSet, AppState } from "../state";
import { uid } from "../../uid";

function todayKey(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function createLibrarySlice(
  set: AppSet,
  get: () => AppState,
): Pick<
  AppState,
  | "addCustomExercise"
  | "updateCustomExercise"
  | "setExerciseNote"
  | "deleteCustomExercise"
  | "logBodyweight"
> {
  return {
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
            ...(exerciseType && exerciseType !== "weight_reps"
              ? { exerciseType }
              : {}),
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
                    patch.exerciseType === "weight_reps"
                      ? undefined
                      : patch.exerciseType,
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
                    e.exerciseId === id
                      ? { ...e, exerciseName: target.name }
                      : e,
                  ),
                }
              : session,
          ),
          templateWorkouts: state.templateWorkouts.map((w) =>
            w.exercises.some((e) => e.exerciseId === id)
              ? {
                  ...w,
                  exercises: w.exercises.filter((e) => e.exerciseId !== id),
                }
              : w,
          ),
          exerciseNotes: state.exerciseNotes.filter((n) => n.id !== id),
        };
      }),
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
  };
}
