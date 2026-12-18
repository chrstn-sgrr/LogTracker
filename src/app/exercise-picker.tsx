import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, Pressable, Text, View } from "react-native";
import { EmptyState, Input } from "@/components/ui";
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

  const query = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      exercises
        .filter((e) =>
          query ? e.name.toLowerCase().includes(query) : true,
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [exercises, query],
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
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-4 pb-8"
        ItemSeparatorComponent={() => (
          <View className="h-px bg-white/[0.06]" />
        )}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => {
              if (templateId) {
                addExerciseToTemplate(templateId, item.id);
              } else if (sessionId) {
                addExerciseToSession(sessionId, item.id);
              }
              router.back();
            }}
            className="flex-row items-center gap-3 bg-zinc-950 px-1 py-3 active:opacity-60"
          >
            <Text className="flex-1 text-base font-medium text-zinc-100">
              {item.name}
            </Text>
            <Text className="text-[10px] font-semibold uppercase tracking-[0.12em] text-zinc-500">
              {item.muscleGroup}
            </Text>
          </Pressable>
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
