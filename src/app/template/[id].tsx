import { Alert, ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button, Card, Input, Label, Muted } from "@/components/ui";
import { SessionExerciseCard } from "@/components/session-exercise-card";
import type { SessionExercise } from "@/types";
import { useAppStore } from "@/store";

export default function TemplateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const template = useAppStore((s) =>
    s.templateWorkouts.find((w) => w.id === id),
  );
  const exercises = useAppStore((s) => s.exercises);
  const renameTemplateWorkout = useAppStore((s) => s.renameTemplateWorkout);
  const deleteTemplateWorkout = useAppStore((s) => s.deleteTemplateWorkout);
  const removeExerciseFromTemplate = useAppStore(
    (s) => s.removeExerciseFromTemplate,
  );
  const addSetToTemplate = useAppStore((s) => s.addSetToTemplate);
  const updateTemplateSet = useAppStore((s) => s.updateTemplateSet);
  const removeSetFromTemplate = useAppStore((s) => s.removeSetFromTemplate);
  const startSessionFromTemplate = useAppStore((s) => s.startSessionFromTemplate);

  const [name, setName] = useState(template?.name ?? "");

  if (!template) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Workout not found.</Muted>
      </View>
    );
  }

  const handleStart = () => {
    const sessionId = startSessionFromTemplate(template.id);
    router.replace(`/workout/${sessionId}`);
  };

  const handleDelete = () => {
    Alert.alert("Delete workout", `Delete “${template.name}”?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteTemplateWorkout(template.id);
          router.back();
        },
      },
    ]);
  };

  const exerciseById = (exerciseId: string) =>
    exercises.find((e) => e.id === exerciseId);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View>
          <Label>Workout</Label>
          <Input
            className="mt-2"
            value={name}
            onChangeText={(text) => {
              setName(text);
              renameTemplateWorkout(template.id, text);
            }}
            placeholder="Workout name"
          />
        </View>

        {template.exercises.length === 0 && (
          <Card>
            <Label>Empty</Label>
            <Muted className="mt-1">
              Add exercises to build this workout.
            </Muted>
          </Card>
        )}

        {template.exercises.map((entry) => {
          const mappedEntry = {
            id: entry.id,
            exerciseId: entry.exerciseId,
            sets: entry.sets.map((s) => ({
              id: s.id,
              weight: s.weight,
              unit: s.unit,
              reps: s.reps,
              done: false,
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
              onChangeSet={(setId, patch) =>
                updateTemplateSet(template.id, entry.id, setId, {
                  ...(patch.weight !== undefined ? { weight: patch.weight } : {}),
                  ...(patch.unit !== undefined ? { unit: patch.unit } : {}),
                  ...(patch.reps !== undefined ? { reps: patch.reps } : {}),
                })
              }
              onRemoveSet={(setId) =>
                removeSetFromTemplate(template.id, entry.id, setId)
              }
              onAddSet={() => addSetToTemplate(template.id, entry.id)}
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

        <View className="gap-2">
          <Button
            title="Start workout"
            className="w-full self-stretch"
            onPress={handleStart}
          />
          <Button
            title="Delete workout"
            variant="secondary"
            className="w-full self-stretch"
            onPress={handleDelete}
          />
        </View>
      </ScrollView>
    </View>
  );
}
