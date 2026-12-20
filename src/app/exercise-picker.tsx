import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, SectionList, Text, View } from "react-native";
import { EmptyState, Input, Label } from "@/components/ui";
import { groupExercises } from "@/domain";
import { useAppStore } from "@/store";

export default function ExercisePickerScreen() {
  const { sessionId, templateId } = useLocalSearchParams<{
    sessionId?: string;
    templateId?: string;
  }>();
  const exercises = useAppStore((s) => s.exercises);
  const addExerciseToSession = useAppStore((s) => s.addExerciseToSession);
  const addExerciseToTemplate = useAppStore((s) => s.addExerciseToTemplate);
  const [search, setSearch] = useState("");

  const sections = useMemo(
    () =>
      groupExercises(exercises, search).map((group) => ({
        title: group.muscleGroup,
        data: group.equipmentGroups,
      })),
    [exercises, search],
  );

  return (
    <View className="flex-1 bg-zinc-950">
      <View className="px-4 pb-2 pt-3">
        <Input
          value={search}
          onChangeText={setSearch}
          placeholder="Search exercises"
          autoCapitalize="none"
        />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.equipment}
        contentContainerClassName="px-4 pb-8"
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => {
          const count = section.data.reduce(
            (sum, group) => sum + group.exercises.length,
            0,
          );
          return (
            <View className="mt-4 mb-2 flex-row items-baseline justify-between px-1">
              <Text className="text-base font-bold capitalize text-zinc-50">
                {section.title}
              </Text>
              <Text className="text-xs font-medium tabular-nums text-zinc-500">
                {count}
              </Text>
            </View>
          );
        }}
        renderItem={({ item }) => (
          <View className="mb-2.5 overflow-hidden rounded-xl border border-line bg-surface">
            <View className="flex-row items-center justify-between bg-white/[0.02] px-3 py-2">
              <Label>{item.equipment}</Label>
              <Text className="text-[11px] font-semibold tabular-nums text-zinc-500">
                {item.exercises.length}
              </Text>
            </View>
            {item.exercises.map((exercise, i) => (
              <Pressable
                key={exercise.id}
                onPress={() => {
                  if (templateId) {
                    addExerciseToTemplate(templateId, exercise.id);
                  } else if (sessionId) {
                    addExerciseToSession(sessionId, exercise.id);
                  }
                  router.back();
                }}
                className={`flex-row items-center gap-3 px-3 py-3 active:bg-white/[0.05] ${
                  i > 0 ? "border-t border-white/[0.06]" : ""
                }`}
              >
                <Text className="flex-1 text-base font-medium text-zinc-100">
                  {exercise.name}
                </Text>
                <Ionicons name="add" size={16} color="#52525b" />
              </Pressable>
            ))}
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            message={`No exercises match "${search}".`}
          />
        }
      />
    </View>
  );
}
