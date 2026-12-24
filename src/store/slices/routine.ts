import { noteFor, withNote } from "../warmups";
import type { AppSet, AppState } from "../state";
import { moveItem } from "../../domain";
import { STARTER_ROUTINES } from "../../starter-routines";
import {
  renumber,
  renumberDays,
  updateTemplate,
  updateTemplateEntry,
} from "../../store-updates";
import type { TemplateWorkout } from "../../types";
import { uid } from "../../uid";
export function createRoutineSlice(
  set: AppSet,
  get: () => AppState,
): Pick<
  AppState,
  | "addStarterRoutine"
  | "addFolder"
  | "renameFolder"
  | "deleteFolder"
  | "addTemplateWorkout"
  | "renameTemplateWorkout"
  | "deleteTemplateWorkout"
  | "duplicateTemplateWorkout"
  | "moveTemplateWorkout"
  | "addExerciseToTemplate"
  | "addExercisesToTemplate"
  | "moveExerciseInTemplate"
  | "removeExerciseFromTemplate"
  | "addSetToTemplate"
  | "updateTemplateSet"
  | "updateTemplateExercise"
  | "removeSetFromTemplate"
> {
  return {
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
            {
              id: folderId,
              name: starter.name,
              createdAt: now,
              updatedAt: now,
            },
          ],
          templateWorkouts: [...state.templateWorkouts, ...days],
        };
      });
      return folderId;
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
        templateWorkouts: state.templateWorkouts.filter(
          (w) => w.folderId !== id,
        ),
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
            position: state.templateWorkouts.filter(
              (w) => w.folderId === folderId,
            ).length,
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
                sets: [
                  {
                    id: uid(),
                    weight: 0,
                    unit: state.unit,
                    type: "working" as const,
                  },
                ],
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
            sets: entry.sets.map((s) =>
              s.id === setId ? { ...s, ...patch } : s,
            ),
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
                  ?.exercises.find((e) => e.id === templateExerciseId)
                  ?.exerciseId ?? "",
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
  };
}
