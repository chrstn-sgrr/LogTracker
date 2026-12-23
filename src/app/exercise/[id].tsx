import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  Label,
  LoadingState,
  Muted,
  NameDialog,
  Title,
} from "@/components/ui";
import { countSessionsUsing } from "@/domain";
import { useAppStore, useStoreHydrated } from "@/store";
import { MUSCLE_GROUPS } from "@/types";

function MetaRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <View className="flex-row items-baseline gap-2">
      <Label className="w-28">{label}</Label>
      <Text className="flex-1 text-sm font-semibold text-zinc-100">{value}</Text>
    </View>
  );
}

function deleteMessage(name: string, used: number): string {
  if (used === 0) return `Delete “${name}”?`;
  const workouts = `${used} ${used === 1 ? "workout" : "workouts"}`;
  return `“${name}” is in ${workouts}. They keep showing its name, and routine days lose it. Delete it?`;
}

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();
  const exercise = useAppStore((s) => s.exercises.find((e) => e.id === id));
  const sessions = useAppStore((s) => s.sessions);
  const updateCustomExercise = useAppStore((s) => s.updateCustomExercise);
  const deleteCustomExercise = useAppStore((s) => s.deleteCustomExercise);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (!hydrated) return <LoadingState />;
  if (!exercise) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Exercise not found.</Muted>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View>
          <Label>
            {exercise.muscleGroup}
            {exercise.isCustom ? " · custom" : ""}
            {exercise.isMachine ? " · machine" : ""}
          </Label>
          <Title className="mt-1">{exercise.name}</Title>
        </View>

        {!exercise.isCustom && (
        <Card>
          <View className="gap-2.5">
            <MetaRow label="Primary" value={exercise.primaryMuscle} />
            <MetaRow
              label="Secondary"
              value={exercise.secondaryMuscles?.join(", ")}
            />
            <MetaRow label="Equipment" value={exercise.equipment} />
            <MetaRow label="Muscle group" value={exercise.muscleGroup} />
          </View>
        </Card>
        )}

        {exercise.isCustom && (
          <Card className="gap-4">
            <View>
              <Label>Muscle group</Label>
              <View className="mt-2 flex-row flex-wrap gap-2">
                {MUSCLE_GROUPS.map((group) => (
                  <Chip
                    key={group}
                    label={group}
                    selected={group === exercise.muscleGroup}
                    onPress={() =>
                      updateCustomExercise(exercise.id, { muscleGroup: group })
                    }
                  />
                ))}
              </View>
            </View>
            <View className="flex-row gap-2">
              <Button
                title="Rename"
                variant="secondary"
                className="flex-1 self-stretch"
                onPress={() => setRenameOpen(true)}
              />
              <Button
                title="Delete"
                variant="destructive"
                className="flex-1 self-stretch"
                onPress={() => setDeleteOpen(true)}
              />
            </View>
          </Card>
        )}
      </ScrollView>

      <NameDialog
        visible={renameOpen}
        title="Rename exercise"
        initialValue={exercise.name}
        onCancel={() => setRenameOpen(false)}
        onConfirm={(name) => {
          updateCustomExercise(exercise.id, { name });
          setRenameOpen(false);
        }}
      />
      <ConfirmDialog
        visible={deleteOpen}
        title="Delete exercise"
        message={deleteMessage(exercise.name, countSessionsUsing(sessions, exercise.id))}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          deleteCustomExercise(exercise.id);
          router.back();
        }}
      />
    </View>
  );
}
