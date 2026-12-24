import { useState } from "react";
import { router } from "expo-router";
import { ScrollView, View } from "react-native";
import { Button, Chip, Input, Label, Muted, Segmented } from "@/components/ui";
import { useAppStore } from "@/store";
import { MUSCLE_GROUPS } from "@/types";
import type { MuscleGroup } from "@/types";

export default function NewExerciseScreen() {
  const addCustomExercise = useAppStore((s) => s.addCustomExercise);
  const [name, setName] = useState("");
  const [muscleGroup, setMuscleGroup] = useState<MuscleGroup | null>(null);
  const [isMachine, setIsMachine] = useState(false);
  const [bodyweight, setBodyweight] = useState(false);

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
                <Chip
                  key={group}
                  label={group}
                  selected={selected}
                  onPress={() => setMuscleGroup(group)}
                />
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

        <View>
          <Label>Logs</Label>
          <Segmented
            options={["Weight", "Bodyweight"] as const}
            value={bodyweight ? "Bodyweight" : "Weight"}
            onChange={(value) => setBodyweight(value === "Bodyweight")}
            className="mt-2"
          />
          <Muted className="mt-2">
            Bodyweight exercises log reps, plus any weight you add, like pull-ups.
          </Muted>
        </View>

        <Button
          title="Save exercise"
          className="w-full self-stretch"
          disabled={!valid}
          onPress={() => {
            if (!valid) return;
            addCustomExercise(
              name.trim(),
              muscleGroup as MuscleGroup,
              isMachine,
              bodyweight ? "bodyweight_reps" : "weight_reps",
            );
            router.back();
          }}
        />

        <Muted>Custom exercises appear alongside the built-in list.</Muted>
      </ScrollView>
    </View>
  );
}
