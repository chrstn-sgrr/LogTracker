import { useMemo, useState } from "react";
import type { Exercise } from "@/types";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, SectionList, Text, View } from "react-native";
import { Button, EmptyState, Input, Label } from "@/components/ui";
import { groupExercises, recentExerciseIds } from "@/domain";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

export default function ExercisePickerScreen() {
  const { sessionId, templateId } = useLocalSearchParams<{
    sessionId?: string;
    templateId?: string;
  }>();
  const exercises = useAppStore((s) => s.exercises);
  const sessions = useAppStore((s) => s.sessions);
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const addExercisesToSession = useAppStore((s) => s.addExercisesToSession);
  const addExercisesToTemplate = useAppStore((s) => s.addExercisesToTemplate);
  const [search, setSearch] = useState("");
  // Insertion order is the order the exercises land in the workout.
  const [picked, setPicked] = useState<string[]>([]);

  const sections = useMemo(() => {
    const groups = groupExercises(exercises, search).map((group) => ({
      title: group.muscleGroup as string,
      data: group.equipmentGroups,
    }));
    if (search.trim() !== "") return groups;
    const recent = recentExerciseIds(sessions)
      .map((id) => exercises.find((e) => e.id === id))
      .filter((e): e is Exercise => e !== undefined);
    return recent.length === 0
      ? groups
      : [
          { title: "Recent", data: [{ equipment: "Recently used", exercises: recent }] },
          ...groups,
        ];
  }, [exercises, sessions, search]);

  const toggle = (id: string) =>
    setPicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );

  const addPicked = () => {
    if (picked.length === 0) return;
    if (templateId) {
      addExercisesToTemplate(templateId, picked);
    } else if (sessionId) {
      addExercisesToSession(sessionId, picked);
    }
    router.back();
  };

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
        keyExtractor={(item, index) => `${item.equipment}-${index}`}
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
            {item.exercises.map((exercise, i) => {
              const selected = picked.includes(exercise.id);
              return (
                <Pressable
                  key={exercise.id}
                  onPress={() => toggle(exercise.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  className={`flex-row items-center gap-3 px-3 py-3 active:bg-white/[0.05] ${
                    selected ? "bg-white/[0.06]" : ""
                  } ${i > 0 ? "border-t border-white/[0.06]" : ""}`}
                >
                  <Text className="flex-1 text-base font-medium text-zinc-100">
                    {exercise.name}
                  </Text>
                  <Ionicons
                    name={selected ? "checkmark-circle" : "add"}
                    size={selected ? 20 : 16}
                    color={selected ? accentHex : "#52525b"}
                  />
                </Pressable>
              );
            })}
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="search-outline"
            message={`No exercises match "${search}".`}
          />
        }
      />
      {picked.length > 0 && (
        <View className="border-t border-line bg-zinc-950 px-4 py-3">
          <Button
            title={`Add ${picked.length} exercise${picked.length === 1 ? "" : "s"}`}
            className="w-full self-stretch"
            onPress={addPicked}
          />
        </View>
      )}
    </View>
  );
}
