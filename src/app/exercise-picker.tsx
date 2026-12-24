import { useMemo, useState } from "react";
import type { Exercise } from "@/types";
import { Stack, router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, SectionList, Text, View } from "react-native";
import { PosePicture } from "@/components/pose-picture";
import { Button, EmptyState, Input, Label } from "@/components/ui";
import { groupExercises, recentExerciseIds } from "@/domain";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

export default function ExercisePickerScreen() {
  const { sessionId, templateId, swapSessionId, swapEntryId } = useLocalSearchParams<{
    sessionId?: string;
    templateId?: string;
    swapSessionId?: string;
    swapEntryId?: string;
  }>();
  const swapSessionExercise = useAppStore((s) => s.swapSessionExercise);
  // Swapping picks one exercise for today and replaces the one being swapped.
  const swapping = swapSessionId !== undefined && swapEntryId !== undefined;
  const swapFrom = useAppStore((s) =>
    swapping
      ? s.sessions
          .find((x) => x.id === swapSessionId)
          ?.exercises.find((e) => e.id === swapEntryId)
      : undefined,
  );
  const exercises = useAppStore((s) => s.exercises);
  const sessions = useAppStore((s) => s.sessions);
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const addExercisesToSession = useAppStore((s) => s.addExercisesToSession);
  const addExercisesToTemplate = useAppStore((s) => s.addExercisesToTemplate);
  const [search, setSearch] = useState("");
  // Insertion order is the order the exercises land in the workout.
  const [picked, setPicked] = useState<string[]>([]);

  const swapGroup = swapFrom
    ? exercises.find((e) => e.id === swapFrom.exerciseId)?.muscleGroup
    : undefined;

  const sections = useMemo(() => {
    const groups = groupExercises(exercises, search)
      .map((group) => ({
        title: group.muscleGroup as string,
        data: group.equipmentGroups,
      }))
      // A swap usually stays in the same muscle group, so that group comes first.
      .sort((a, b) => Number(b.title === swapGroup) - Number(a.title === swapGroup));
    if (search.trim() !== "") return groups;
    const recent = recentExerciseIds(sessions)
      .map((id) => exercises.find((e) => e.id === id))
      .filter((e): e is Exercise => e !== undefined);
    return recent.length === 0 || swapping
      ? groups
      : [
          { title: "Recent", data: [{ equipment: "", exercises: recent }] },
          ...groups,
        ];
  }, [exercises, sessions, search, swapGroup, swapping]);

  const toggle = (id: string) => {
    if (swapping) {
      swapSessionExercise(swapSessionId, swapEntryId, id);
      router.back();
      return;
    }
    setPicked((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id],
    );
  };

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
      <Stack.Screen options={{ title: swapping ? "Swap exercise" : "Add exercise" }} />
      <View className="px-4 pb-2 pt-3">
        {swapping && (
          <Text className="mb-2 text-sm text-zinc-400">
            Pick the exercise to do today. The routine day keeps its plan.
          </Text>
        )}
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
        // className props do not reach a SectionList content container on web, so the margin is a style.
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32 }}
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
            {item.equipment !== "" && (
              <View className="flex-row items-center justify-between bg-white/[0.02] px-3 py-2">
                <Label>{item.equipment}</Label>
                <Text className="text-[11px] font-semibold tabular-nums text-zinc-500">
                  {item.exercises.length}
                </Text>
              </View>
            )}
            {item.exercises.map((exercise, i) => {
              const selected = picked.includes(exercise.id);
              return (
                <Pressable
                  key={exercise.id}
                  onPress={() => toggle(exercise.id)}
                  accessibilityRole={swapping ? "button" : "checkbox"}
                  accessibilityState={swapping ? undefined : { checked: selected }}
                  className={`flex-row items-center gap-3 px-3 py-3 active:bg-white/[0.05] ${
                    selected ? "bg-white/[0.06]" : ""
                  } ${i > 0 ? "border-t border-white/[0.06]" : ""}`}
                >
                  <PosePicture exerciseId={exercise.id} size={36} />
                  <Text className="flex-1 text-base font-medium text-zinc-100">
                    {exercise.name}
                  </Text>
                  {!swapping && (
                    <Ionicons
                      name={selected ? "checkmark-circle" : "add"}
                      size={selected ? 20 : 16}
                      color={selected ? accentHex : "#52525b"}
                    />
                  )}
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
