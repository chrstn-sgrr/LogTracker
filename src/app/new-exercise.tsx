import { useState } from "react";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Button, Input, Label, Muted, Segmented } from "@/components/ui";
import { useAppStore } from "@/store";
import { MUSCLE_GROUPS } from "@/types";
import type { MuscleGroup } from "@/types";

export default function NewExerciseScreen() {
  const addCustomExercise = useAppStore((s) => s.addCustomExercise);
  const [name, setName] = useState("");
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | null>(null);
  const [isMachine, setIsMachine] = useState(false);

  const valid = name.trim().length > 0 && muscleGroup !== null;

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-5 p-4">
        <View>
          <Label>Name</Label>
          <Input
            className="mt-2"
            value={name}
            onChangeText={setName}
            placeholder="e.g. Smith Machine RDL"
            autoFocus
          />
        </View>

        <View>
          <Label>Muscle group</Label>
          <View className="mt-2 flex-row flex-wrap gap-2">
            {MUSCLE_GROUPS.map((group) => {
              const selected = group === muscleGroup;
              return (
                <Pressable
                  key={group}
                  onPress={() => setMuscleGroup(group)}
                  className={`rounded-full px-4 py-2.5 active:bg-zinc-800 ${
                    selected
                      ? "bg-accent"
                      : "border border-line bg-inset"
                  }`}
                >
                  <Text
                    className={`text-sm font-semibold capitalize ${
                      selected ? "text-zinc-950" : "text-zinc-300"
                    }`}
                  >
                    {group}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View>
          <Label>Equipment</Label>
          <Segmented
            options={["Free weight", "Machine"] as const}
            value={isMachine ? "Machine" : "Free weight"}
            onChange={(value) => setIsMachine(value === "Machine")}
            className="mt-2"
          />
          <Muted className="mt-2">
            Machine brand is set per workout, for gyms with different equipment.
          </Muted>
        </View>

        <Button
          title="Save exercise"
          className="w-full self-stretch"
          disabled={!valid}
          onPress={() => {
            if (!valid) return;
            addCustomExercise(name.trim(), muscleGroup as MuscleGroup, isMachine);
            router.back();
          }}
        />

        <Muted>Custom exercises appear alongside the built-in list.</Muted>
      </ScrollView>
    </View>
  );
}
