import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Button, Label, Muted, Segmented, Sheet } from "@/components/ui";
import { MUSCLE_GROUPS } from "@/types";
import type { ReadinessCheckIn } from "@/types";

const DEFAULT_READINESS: ReadinessCheckIn = {
  sleep: "okay",
  soreness: "none",
  soreMuscles: [],
  nutrition: "met",
  preWorkoutMeal: true,
  stress: "moderate",
};

export function ReadinessSheet({
  value,
  onSave,
  onClose,
}: {
  value: ReadinessCheckIn | null;
  onSave: (readiness: ReadinessCheckIn) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<ReadinessCheckIn>(
    value ?? { ...DEFAULT_READINESS, soreMuscles: [] },
  );
  const update = (patch: Partial<ReadinessCheckIn>) =>
    setDraft((current) => ({ ...current, ...patch }));

  return (
    <Sheet title="How are you feeling today?" onClose={onClose}>
      <ScrollView
        className="mt-3 max-h-[70vh]"
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-4">
          <View>
            <Label>Sleep since last session</Label>
            <Segmented
              options={["poor", "okay", "good"] as const}
              value={draft.sleep}
              onChange={(sleep) => update({ sleep })}
              className="mt-2"
            />
          </View>

          <View>
            <Label>Soreness</Label>
            <Segmented
              options={["none", "mild", "severe"] as const}
              value={draft.soreness}
              onChange={(soreness) =>
                update({
                  soreness,
                  soreMuscles:
                    soreness === "none" ? [] : draft.soreMuscles,
                })
              }
              className="mt-2"
            />
            {draft.soreness !== "none" && (
              <View className="mt-2 flex-row flex-wrap gap-2">
                {MUSCLE_GROUPS.map((group) => {
                  const selected = draft.soreMuscles.includes(group);
                  return (
                    <Pressable
                      key={group}
                      onPress={() =>
                        update({
                          soreMuscles: selected
                            ? draft.soreMuscles.filter((g) => g !== group)
                            : [...draft.soreMuscles, group],
                        })
                      }
                      className={`rounded-full px-3 py-2 active:bg-zinc-800 ${
                        selected ? "bg-accent" : "border border-line bg-inset"
                      }`}
                    >
                      <Text
                        className={`text-xs font-semibold capitalize ${
                          selected ? "text-zinc-950" : "text-zinc-300"
                        }`}
                      >
                        {group}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          <View>
            <Label>Nutrition since last session</Label>
            <Segmented
              options={["missed", "partial", "met"] as const}
              value={draft.nutrition}
              onChange={(nutrition) => update({ nutrition })}
              className="mt-2"
            />
          </View>

          <View>
            <Label>Pre-workout meal or drink today</Label>
            <Segmented
              options={["no", "yes"] as const}
              value={draft.preWorkoutMeal ? "yes" : "no"}
              onChange={(value) => update({ preWorkoutMeal: value === "yes" })}
              className="mt-2"
            />
          </View>

          <View>
            <Label>Stress</Label>
            <Segmented
              options={["low", "moderate", "high"] as const}
              value={draft.stress}
              onChange={(stress) => update({ stress })}
              className="mt-2"
            />
          </View>

          <Muted className="text-xs">
            Recommendations adjust from these answers. You can edit them any
            time.
          </Muted>
        </View>
      </ScrollView>

      <View className="mt-4 flex-row gap-2">
        <Button
          title="Cancel"
          variant="secondary"
          className="flex-1 self-stretch"
          onPress={onClose}
        />
        <Button
          title="Save"
          className="flex-1 self-stretch"
          onPress={() => {
            onSave(draft);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}
