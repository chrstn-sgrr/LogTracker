import { useEffect, useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { Image, ScrollView, Text, View } from "react-native";
import { Card, Label, Muted, Title } from "@/components/ui";
import { GUIDE_ATTRIBUTION, guideFrameUrl } from "@/guide";
import { useAppStore } from "@/store";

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
  const exercise = useAppStore((s) => s.exercises.find((e) => e.id === id));

  const [frame, setFrame] = useState<1 | 2 | 3>(1);
  const guideSlug = exercise?.guideSlug;

  useEffect(() => {
    if (!guideSlug) return;
    const timer = setInterval(() => {
      setFrame((f) => (((f % 3) + 1) as 1 | 2 | 3));
    }, 800);
    return () => clearInterval(timer);
  }, [guideSlug]);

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

        {guideSlug ? (
          <Card>
            <Image
              source={{ uri: guideFrameUrl(guideSlug, frame) }}
              className="aspect-square w-full rounded-lg bg-zinc-950"
              resizeMode="contain"
              accessibilityLabel={`${exercise.name} pose frame ${frame}`}
            />
            <Muted className="mt-2 text-center">
              Frame {frame}/3 · {GUIDE_ATTRIBUTION}
            </Muted>
          </Card>
        ) : (
          <Card>
            <Muted>No guide artwork for custom exercises.</Muted>
          </Card>
        )}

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
