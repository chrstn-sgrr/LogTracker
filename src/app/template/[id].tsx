import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button, ConfirmDialog, EmptyState, Input, Label, LoadingState, Muted } from "@/components/ui";
import { SessionExerciseCard } from "@/components/session-exercise-card";
import type { SessionExercise } from "@/types";
import { useAppStore, useStoreHydrated } from "@/store";

export default function TemplateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();
  const template = useAppStore((s) =>
    s.templateWorkouts.find((w) => w.id === id),
  );
  const exercises = useAppStore((s) => s.exercises);
  const unit = useAppStore((s) => s.unit);
  const renameTemplateWorkout = useAppStore((s) => s.renameTemplateWorkout);
  const deleteTemplateWorkout = useAppStore((s) => s.deleteTemplateWorkout);
  const removeExerciseFromTemplate = useAppStore(
    (s) => s.removeExerciseFromTemplate,
  );
  const addSetToTemplate = useAppStore((s) => s.addSetToTemplate);
  const updateTemplateSet = useAppStore((s) => s.updateTemplateSet);
  const updateTemplateExercise = useAppStore((s) => s.updateTemplateExercise);
  const removeSetFromTemplate = useAppStore((s) => s.removeSetFromTemplate);

  // Null until edited so a fresh render after store hydration shows the saved name.
  const [draftName, setDraftName] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  if (!hydrated) return <LoadingState />;
  if (!template) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Workout not found.</Muted>
      </View>
    );
  }

  const name = draftName ?? template.name;

  // Day is saved live in the store and linked to its routine on creation;
  // this just returns there so building a multi-day split never starts a session.
  const handleAddToRoutine = () => {
    router.back();
  };

  const handleDelete = () => setConfirmDeleteOpen(true);

  const exerciseById = (exerciseId: string) =>
    exercises.find((e) => e.id === exerciseId);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View>
          <Label>Day</Label>
          <Input
            className="mt-2"
            value={name}
            onChangeText={(text) => {
              setDraftName(text);
              renameTemplateWorkout(template.id, text);
            }}
            placeholder="Day name"
          />
        </View>

        {template.exercises.length === 0 && (
          <EmptyState
            icon="barbell-outline"
            message="Add exercises to build this day."
          />
        )}

        {template.exercises.map((entry) => {
          const mappedEntry = {
            id: entry.id,
            exerciseId: entry.exerciseId,
            machineBrand: entry.machineBrand ?? "",
            notes: entry.notes ?? "",
            targetRepMin: entry.repMin,
            targetRepMax: entry.repMax,
            restSeconds: entry.restSeconds,
            autoWarmups: entry.autoWarmups,
            sets: entry.sets.map((s) => ({
              id: s.id,
              weight: s.weight,
              unit: s.unit,
              reps: 0,
              done: false,
              type: s.type,
            })),
          } as SessionExercise;
          return (
            <SessionExerciseCard
              key={entry.id}
              entry={mappedEntry}
              exercise={exerciseById(entry.exerciseId)}
              prevPerformance={null}
              editable
              hideDone
              pickerUnit={unit}
              onChangeSet={(setId, patch) =>
                updateTemplateSet(template.id, entry.id, setId, {
                  ...(patch.weight !== undefined ? { weight: patch.weight } : {}),
                  ...(patch.unit !== undefined ? { unit: patch.unit } : {}),
                  ...(patch.type !== undefined ? { type: patch.type } : {}),
                })
              }
              onChangeMeta={(patch) =>
                updateTemplateExercise(template.id, entry.id, {
                  ...(patch.machineBrand !== undefined
                    ? { machineBrand: patch.machineBrand }
                    : {}),
                  ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
                  ...(patch.targetRepMin !== undefined
                    ? { repMin: patch.targetRepMin }
                    : {}),
                  ...(patch.targetRepMax !== undefined
                    ? { repMax: patch.targetRepMax }
                    : {}),
                  ...(patch.restSeconds !== undefined
                    ? { restSeconds: patch.restSeconds }
                    : {}),
                  ...(patch.autoWarmups !== undefined
                    ? { autoWarmups: patch.autoWarmups }
                    : {}),
                })
              }
              onRemoveSet={(setId) =>
                removeSetFromTemplate(template.id, entry.id, setId)
              }
              onAddSet={(type) =>
                addSetToTemplate(template.id, entry.id, type)
              }
              onRemoveExercise={() =>
                removeExerciseFromTemplate(template.id, entry.id)
              }
            />
          );
        })}

        <Button
          title="Add exercise"
          variant="secondary"
          className="w-full self-stretch"
          onPress={() =>
            router.push(`/exercise-picker?templateId=${template.id}`)
          }
        />

        <View className="gap-3">
          <Button
            title="Add to routine"
            className="w-full self-stretch"
            onPress={handleAddToRoutine}
          />
          <Button
            title="Delete day"
            variant="destructive"
            className="w-full self-stretch"
            onPress={handleDelete}
          />
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmDeleteOpen}
        title="Delete day"
        message={`Delete “${template.name}”?`}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          deleteTemplateWorkout(template.id);
          router.back();
        }}
      />
    </View>
  );
}
