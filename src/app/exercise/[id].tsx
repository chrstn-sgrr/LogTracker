import { useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { Card, Label, LoadingState, Muted, Title } from "@/components/ui";
import { useAppStore, useStoreHydrated } from "@/store";

function MetaRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <View className="flex-row items-baseline gap-2">
      <Label className="w-28">{label}</Label>
      <Text className="flex-1 text-sm font-semibold text-zinc-100">{value}</Text>
    </View>
  );
}

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();
  const exercise = useAppStore((s) => s.exercises.find((e) => e.id === id));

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
      </ScrollView>
    </View>
  );
}
