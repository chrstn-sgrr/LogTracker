import { useState } from "react";
import { Linking, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, IconButton, Label, Muted, Segmented, Title } from "@/components/ui";
import { chartPoints, convertWeight, formatWeight } from "@/domain";
import { useAppStore } from "@/store";
import { ACCENT_PRESETS, getAccentPreset } from "@/theme";
import { MUSCLE_GROUPS } from "@/types";
import type { Unit } from "@/types";

const UNITS: Unit[] = ["lb", "kg"];
const CORNERS = ["Sharp", "Rounded"] as const;

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

function formatDay(date: string): string {
  const [, month, day] = date.split("-");
  const label = MONTHS[Number(month) - 1];
  return label ? `${label} ${Number(day)}` : date;
}

function BodyweightChart({ values }: { values: number[] }) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const [width, setWidth] = useState(0);
  const height = 112;
  const points = chartPoints(values, width, height);

  return (
    <View
      className="h-28 w-full"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      {points.slice(0, -1).map((point, i) => {
        const next = points[i + 1];
        const length = Math.hypot(next.x - point.x, next.y - point.y);
        const angle = (Math.atan2(next.y - point.y, next.x - point.x) * 180) / Math.PI;
        return (
          <View
            key={`segment-${i}`}
            style={{
              position: "absolute",
              left: (point.x + next.x) / 2 - length / 2,
              top: (point.y + next.y) / 2 - 1,
              width: length,
              height: 2,
              backgroundColor: accentHex,
              transform: [{ rotate: `${angle}deg` }],
            }}
          />
        );
      })}
      {points.map((point, i) => (
        <View
          key={`point-${i}`}
          className="absolute h-2.5 w-2.5 rounded-full bg-accent"
          style={{ left: point.x - 5, top: point.y - 5 }}
        />
      ))}
    </View>
  );
}

export default function SettingsScreen() {
  const unit = useAppStore((s) => s.unit);
  const setUnit = useAppStore((s) => s.setUnit);
  const accentId = useAppStore((s) => s.accentId);
  const setAccent = useAppStore((s) => s.setAccent);
  const accentHex = getAccentPreset(accentId).hex;
  const roundedCorners = useAppStore((s) => s.roundedCorners);
  const setRoundedCorners = useAppStore((s) => s.setRoundedCorners);
  const warmupScheme = useAppStore((s) => s.warmupScheme);
  const setWarmupScheme = useAppStore((s) => s.setWarmupScheme);
  const bodyweightEntries = useAppStore((s) => s.bodyweightEntries);
  const logBodyweight = useAppStore((s) => s.logBodyweight);
  const [draftWeight, setDraftWeight] = useState("");

  const sorted = [...bodyweightEntries].sort((a, b) => a.date.localeCompare(b.date));
  const values = sorted.map((e) => convertWeight(e.weight, e.unit, unit));
  const latest = sorted[sorted.length - 1];
  const delta =
    values.length > 1 ? values[values.length - 1] - values[0] : 0;

  const handleLog = () => {
    const parsed = Number(draftWeight.trim().replace(",", "."));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    logBodyweight(parsed, unit);
    setDraftWeight("");
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Card>
          <Title>Accent color</Title>
          <Muted className="mt-1">Applies across the app instantly.</Muted>
          <View className="mt-3 flex-row flex-wrap gap-3">
            {ACCENT_PRESETS.map((preset) => {
              const selected = preset.id === accentId;
              return (
                <Pressable
                  key={preset.id}
                  onPress={() => setAccent(preset.id)}
                  accessibilityLabel={preset.name}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  className={`h-10 w-10 items-center justify-center rounded-full ${
                    selected ? "border-2 border-zinc-50" : "border border-white/10"
                  }`}
                  style={{ backgroundColor: preset.hex }}
                >
                  {selected && (
                    <Ionicons name="checkmark" size={18} color="#09090b" />
                  )}
                </Pressable>
              );
            })}
          </View>
          <Text className="mt-2 text-sm text-zinc-300">
            {getAccentPreset(accentId).name}
          </Text>
        </Card>

        <Card>
          <Title>Corners</Title>
          <Muted className="mt-1">Applies across the app instantly.</Muted>
          <Segmented
            options={CORNERS}
            value={roundedCorners ? "Rounded" : "Sharp"}
            onChange={(value) => setRoundedCorners(value === "Rounded")}
            className="mt-3"
          />
        </Card>

        <Card>
          <Title>Warmup generator</Title>
          <Muted className="mt-1">
            Used by exercises set to Auto warmups. Each row is one set: percent
            of the heaviest working weight and target reps (e.g. 6-10).
          </Muted>
          {warmupScheme.map((step, i) => (
            <View key={i} className="mt-2 flex-row items-center gap-2">
              <TextInput
                className="h-12 w-16 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
                value={step.percent > 0 ? String(step.percent) : ""}
                onChangeText={(text) => {
                  const n = Number(text.trim().replace(",", "."));
                  const percent = Number.isFinite(n) ? Math.min(n, 100) : 0;
                  setWarmupScheme(
                    warmupScheme.map((s, index) =>
                      index === i ? { ...s, percent } : s,
                    ),
                  );
                }}
                keyboardType="decimal-pad"
                inputMode="decimal"
                placeholder="50"
                placeholderTextColor="#52525b"
              />
              <Text className="text-zinc-500">%</Text>
              <TextInput
                className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50 tabular-nums"
                value={step.reps}
                onChangeText={(text) =>
                  setWarmupScheme(
                    warmupScheme.map((s, index) =>
                      index === i ? { ...s, reps: text } : s,
                    ),
                  )
                }
                placeholder="6-10"
                placeholderTextColor="#52525b"
                autoCapitalize="none"
              />
              <IconButton
                icon="close"
                size="sm"
                dim
                onPress={() =>
                  setWarmupScheme(
                    warmupScheme.filter((_, index) => index !== i),
                  )
                }
              />
            </View>
          ))}
          <Pressable
            onPress={() =>
              setWarmupScheme([...warmupScheme, { percent: 0, reps: "5" }])
            }
            className="mt-2 h-12 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 active:bg-zinc-800"
          >
            <Ionicons name="add" size={16} color={accentHex} />
            <Text className="text-sm font-semibold text-accent">Add step</Text>
          </Pressable>
        </Card>

        <Card>
          <Title>Units</Title>
          <Muted className="mt-1">
            Applies to volume totals and the routine weight picker. Logged
            sets keep the unit they were entered in.
          </Muted>
          <Segmented
            options={UNITS}
            value={unit}
            onChange={setUnit}
            className="mt-3"
          />
        </Card>

        <Card>
          <Title>Bodyweight</Title>
          <Muted className="mt-1">
            Optional weigh-ins, one per day. Logging again today replaces
            today&apos;s entry.
          </Muted>
          {latest && (
            <View className="mt-2 flex-row items-baseline gap-2">
              <Text className="text-xl font-bold text-zinc-50 tabular-nums">
                {formatWeight(values[values.length - 1], unit)}
              </Text>
              {values.length > 1 && (
                <Text className="text-sm font-semibold text-accent tabular-nums">
                  {delta > 0 ? "+" : ""}
                  {formatWeight(delta, unit)}
                </Text>
              )}
              <Muted>{formatDay(latest.date)}</Muted>
            </View>
          )}
          <View className="mt-3 flex-row items-center gap-2">
            <TextInput
              className="h-12 flex-1 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50 tabular-nums"
              value={draftWeight}
              onChangeText={setDraftWeight}
              onSubmitEditing={handleLog}
              keyboardType="decimal-pad"
              inputMode="decimal"
              placeholder={`Body weight (${unit})`}
              placeholderTextColor="#52525b"
            />
            <Pressable
              onPress={handleLog}
              className="h-12 items-center justify-center rounded-xl bg-accent px-5 active:opacity-80"
            >
              <Text className="text-sm font-bold text-zinc-950">Log</Text>
            </Pressable>
          </View>
          {values.length >= 2 ? (
            <View className="mt-3 rounded-xl bg-inset p-3">
              <BodyweightChart values={values} />
              <View className="mt-1 flex-row justify-between">
                <Muted>{formatDay(sorted[0].date)}</Muted>
                <Muted>{formatDay(latest.date)}</Muted>
              </View>
            </View>
          ) : (
            <Muted className="mt-2">
              {values.length === 1
                ? "Log another weigh-in to see your trend."
                : "No weigh-ins yet. Log one whenever you weigh in."}
            </Muted>
          )}
        </Card>

        <View className="px-1">
          <Label>Storage</Label>
          <Muted className="mt-1">
            Workouts, routines, custom exercises, bodyweight entries, and
            settings are saved locally on this device and survive reloads. The
            seeded exercise library ships with the app and is not stored.
          </Muted>
        </View>

        <Card>
          <Title>Credits</Title>
          <Muted className="mt-1">
            Exercise library metadata via the open-source Workout Guide
            package (@bryllim/workout-guide, MIT).
          </Muted>
          <Pressable
            className="mt-2 flex-row items-center justify-between py-1 active:opacity-60"
            onPress={() => Linking.openURL("https://github.com/everkinetic/data")}
          >
            <Text className="text-sm font-semibold text-zinc-100">
              Everkinetic exercise data (GitHub)
            </Text>
            <Ionicons name="chevron-forward" size={16} color="#52525b" />
          </Pressable>
          <Pressable
            className="flex-row items-center justify-between py-1 active:opacity-60"
            onPress={() => Linking.openURL("https://bryllim.com")}
          >
            <Text className="text-sm font-semibold text-zinc-100">Bryl Lim</Text>
            <Ionicons name="chevron-forward" size={16} color="#52525b" />
          </Pressable>
        </Card>

        <Label className="text-center">
          {MUSCLE_GROUPS.length} muscle groups · LogTracker v0
        </Label>
      </ScrollView>
    </View>
  );
}
