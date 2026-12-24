import { useMemo, useState } from "react";
import { router } from "expo-router";
import { Pressable, SectionList, Text, View } from "react-native";
import { PosePicture } from "@/components/pose-picture";
import { Button, Chip, Input, Muted, SectionLabel } from "@/components/ui";
import { exerciseEquipment } from "@/domain";
import { MUSCLE_GROUPS } from "@/types";
import type { Exercise, MuscleGroup } from "@/types";
import { useAppStore } from "@/store";

export default function ExercisesScreen() {
  const exercises = useAppStore((s) => s.exercises);
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState<MuscleGroup | null>(null);

  const query = search.trim().toLowerCase();
  const sections = useMemo(
    () =>
      MUSCLE_GROUPS.filter((g) => group === null || g === group)
        .map((g) => ({
          title: g,
          data: exercises.filter(
            (e) =>
              e.muscleGroup === g &&
              (query ? e.name.toLowerCase().includes(query) : true),
          ),
        }))
        .filter((s) => s.data.length > 0),
    [exercises, query, group],
  );

  const header = (
    <View className="gap-3 pb-1">
      <Input
        value={search}
        onChangeText={setSearch}
        placeholder="Search exercises"
        autoCapitalize="none"
      />
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel="Muscle group filter"
        className="flex-row flex-wrap gap-2"
      >
        <Chip label="All" selected={group === null} onPress={() => setGroup(null)} />
        {MUSCLE_GROUPS.map((g) => (
          <Chip
            key={g}
            label={g}
            selected={group === g}
            onPress={() => setGroup(group === g ? null : g)}
          />
        ))}
      </View>
      <Button
        title="New exercise"
        variant="secondary"
        className="w-full self-stretch"
        onPress={() => router.push("/new-exercise")}
      />
    </View>
  );

  return (
    <View className="flex-1 bg-zinc-950">
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ padding: 16 }}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        renderSectionHeader={({ section }) => (
          <View className="pb-1 pt-4">
            <SectionLabel className="capitalize">{section.title}</SectionLabel>
          </View>
        )}
        renderItem={({ item, index }) => (
          <ExerciseRow exercise={item} first={index === 0} />
        )}
        ListEmptyComponent={
          <Muted className="pt-3">
            {exercises.length === 0
              ? "No exercises yet."
              : query
                ? `No exercises match “${search}”.`
                : "No exercises in this group."}
          </Muted>
        }
      />
    </View>
  );
}

function ExerciseRow({ exercise, first }: { exercise: Exercise; first: boolean }) {
  return (
    <Pressable
      onPress={() => router.push(`/exercise/${exercise.id}`)}
      className={`py-3 active:opacity-60 ${first ? "" : "border-t border-white/[0.06]"}`}
    >
      <View className="flex-row items-center justify-between gap-3">
        <PosePicture exerciseId={exercise.id} size={44} />
        <View className="flex-1">
          <Text className="text-base font-medium text-zinc-100">
            {exercise.name}
          </Text>
          <Text className="mt-0.5 text-xs text-zinc-500">
            {exerciseEquipment(exercise)}
          </Text>
        </View>
        {exercise.isCustom && (
          <View className="rounded-full bg-zinc-800 px-2 py-0.5">
            <Text className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
              custom
            </Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}
