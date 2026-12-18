import { useMemo, useState } from "react";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Button, Input, Muted, SectionLabel } from "@/components/ui";
import { MUSCLE_GROUPS } from "@/types";
import type { Exercise } from "@/types";
import { useAppStore } from "@/store";

export default function ExercisesScreen() {
  const exercises = useAppStore((s) => s.exercises);
  const [search, setSearch] = useState("");

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      exercises.filter((e) =>
        query ? e.name.toLowerCase().includes(query) : true,
      ),
    [exercises, query],
  );

  const sections = useMemo(
    () =>
      MUSCLE_GROUPS.map((group) => ({
        title: group,
        data: filtered.filter((e) => e.muscleGroup === group),
      })).filter((s) => s.data.length > 0),
    [filtered],
  );

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-3 p-4">
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Search exercises"
          autoCapitalize="none"
        />
        <Button
          title="New exercise"
          variant="secondary"
          className="w-full self-stretch"
          onPress={() => router.push("/new-exercise")}
        />
        {exercises.length === 0 && (
          <Muted>No exercises yet.</Muted>
        )}
        {sections.map((section) => (
          <View key={section.title} className="pt-2">
            <SectionLabel className="capitalize">{section.title}</SectionLabel>
            <View>
              {section.data.map((exercise, i) => (
                <ExerciseRow key={exercise.id} exercise={exercise} first={i === 0} />
              ))}
            </View>
          </View>
        ))}
        {sections.length === 0 && exercises.length > 0 && (
          <Muted>No exercises match “{search}”.</Muted>
        )}
      </ScrollView>
    </View>
  );
}

function ExerciseRow({ exercise, first }: { exercise: Exercise; first: boolean }) {
  return (
    <Pressable
      onPress={() => router.push(`/exercise/${exercise.id}`)}
      className={`py-3.5 active:opacity-60 ${first ? "" : "border-t border-white/[0.06]"}`}
    >
      <View className="flex-row items-center justify-between">
        <Text className="text-base font-medium text-zinc-100">
          {exercise.name}
        </Text>
        <View className="flex-row gap-2">
          {exercise.isCustom && (
            <View className="rounded-full bg-zinc-800 px-2 py-0.5">
              <Text className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                custom
              </Text>
            </View>
          )}
          {exercise.isMachine && (
            <View className="rounded-full bg-zinc-800 px-2 py-0.5">
              <Text className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                machine
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
