import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { FlatList, Image, Pressable, Text, View } from "react-native";
import { Input, Muted } from "@/components/ui";
import { guideFrameUrl } from "@/guide";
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
          <View className="h-px bg-zinc-800" />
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
            {item.guideSlug && (
              <Image
                source={{ uri: guideFrameUrl(item.guideSlug, 1) }}
                className="h-11 w-11 rounded-lg bg-zinc-900"
                resizeMode="contain"
              />
            )}
            <Text className="flex-1 text-base font-medium text-zinc-100">
              {item.name}
            </Text>
            <Text className="text-[10px] font-bold uppercase tracking-[0.12em] text-zinc-600">
              {item.muscleGroup}
            </Text>
          </Pressable>
        )}
        ListEmptyComponent={<Muted>No exercises match “{search}”.</Muted>}
      />
    </View>
  );
}
