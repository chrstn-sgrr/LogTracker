import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { Card, Label, Muted, Segmented, Title } from "@/components/ui";
import { GUIDE_ATTRIBUTION } from "@/guide";
import { useAppStore } from "@/store";
import { MUSCLE_GROUPS } from "@/types";
import type { Unit } from "@/types";

const UNITS: Unit[] = ["lb", "kg"];
const REST_OPTIONS = [15, 30, 45, 60, 90, 120, 150, 180, 240, 300];

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

export default function SettingsScreen() {
  const unit = useAppStore((s) => s.unit);
  const setUnit = useAppStore((s) => s.setUnit);
  const restDurationSeconds = useAppStore((s) => s.restDurationSeconds);
  const setRestDuration = useAppStore((s) => s.setRestDuration);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Card>
          <Title>Units</Title>
          <Muted className="mt-1">
            Applies to volume totals. Set weights are stored as entered.
          </Muted>
          <Segmented
            options={UNITS}
            value={unit}
            onChange={setUnit}
            className="mt-3"
          />
        </Card>

        <Card>
          <Title>Rest timer</Title>
          <Muted className="mt-1">
            Starts after a set is marked done. Between 15s and 5m.
          </Muted>
          <View className="mt-3 flex-row flex-wrap gap-2">
            {REST_OPTIONS.map((seconds) => {
              const selected = seconds === restDurationSeconds;
              return (
                <Pressable
                  key={seconds}
                  onPress={() => setRestDuration(seconds)}
                  className={`rounded-lg px-3 py-2 active:bg-zinc-800 ${
                    selected
                      ? "bg-accent"
                      : "border border-zinc-800 bg-zinc-950"
                  }`}
                >
                  <Text
                    className={`text-sm font-bold ${
                      selected ? "text-zinc-950" : "text-zinc-400"
                    }`}
                  >
                    {formatDuration(seconds)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card>
          <Label>Storage</Label>
          <Muted className="mt-1">
            Data is in-memory only in this version — it resets when the app
            reloads.
          </Muted>
        </Card>

        <Card>
          <Title>Credits</Title>
          <Muted className="mt-1">
            Exercise library metadata and pose artwork via the open-source
            Workout Guide package. {GUIDE_ATTRIBUTION}
          </Muted>
          <Pressable
            className="mt-2 active:opacity-60"
            onPress={() =>
              Linking.openURL("https://creativecommons.org/licenses/by-sa/4.0/")
            }
          >
            <Text className="text-sm font-bold text-accent">
              CC BY-SA 4.0 license
            </Text>
          </Pressable>
          <Pressable
            className="mt-1.5 active:opacity-60"
            onPress={() => Linking.openURL("https://github.com/everkinetic/data")}
          >
            <Text className="text-sm font-bold text-accent">
              Everkinetic exercise data (GitHub)
            </Text>
          </Pressable>
          <Pressable
            className="mt-1.5 active:opacity-60"
            onPress={() => Linking.openURL("https://bryllim.com")}
          >
            <Text className="text-sm font-bold text-accent">Bryl Lim</Text>
          </Pressable>
        </Card>

        <Label className="text-center">
          {MUSCLE_GROUPS.length} muscle groups · LogTracker v0
        </Label>
      </ScrollView>
    </View>
  );
}
