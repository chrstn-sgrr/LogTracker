import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, Label, Muted } from "@/components/ui";
import { startOfWeek, weekHeading } from "@/progress";
import { weeklyMuscleSets } from "@/training-stats";
import { MUSCLE_GROUPS } from "@/types";
import type { Exercise, Session } from "@/types";

function formatSets(count: number): string {
  return Number.isInteger(count) ? String(count) : count.toFixed(1);
}

/** Sets per muscle group for one week; a secondary muscle counts half a set. */
export function MuscleSetsCard({
  sessions,
  exercises,
  now,
}: {
  sessions: Session[];
  exercises: Exercise[];
  now: number;
}) {
  const [weeksBack, setWeeksBack] = useState(0);
  const thisWeek = new Date(startOfWeek(now));
  const weekStart = new Date(
    thisWeek.getFullYear(),
    thisWeek.getMonth(),
    thisWeek.getDate() - weeksBack * 7,
  ).getTime();
  const totals = weeklyMuscleSets(sessions, exercises, weekStart);
  const max = Math.max(1, ...MUSCLE_GROUPS.map((g) => totals[g]));

  return (
    <Card>
      <View className="flex-row items-center justify-between">
        <View>
          <Label>Sets per muscle</Label>
          <Text className="mt-1 text-base font-semibold text-zinc-50">
            {weekHeading(weekStart, now)}
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Pressable
            onPress={() => setWeeksBack(weeksBack + 1)}
            accessibilityRole="button"
            accessibilityLabel="Previous week"
            className="h-11 w-11 items-center justify-center rounded-lg active:bg-zinc-800"
          >
            <Ionicons name="chevron-back" size={18} color="#a1a1aa" />
          </Pressable>
          <Pressable
            onPress={() => setWeeksBack(weeksBack - 1)}
            disabled={weeksBack === 0}
            accessibilityRole="button"
            accessibilityLabel="Next week"
            className={`h-11 w-11 items-center justify-center rounded-lg active:bg-zinc-800 ${
              weeksBack === 0 ? "opacity-30" : ""
            }`}
          >
            <Ionicons name="chevron-forward" size={18} color="#a1a1aa" />
          </Pressable>
        </View>
      </View>
      <View className="mt-3 gap-2.5">
        {MUSCLE_GROUPS.map((group) => (
          <View key={group} className="flex-row items-center gap-3">
            <Text className="w-20 text-sm capitalize text-zinc-300">{group}</Text>
            <View className="h-2 flex-1 overflow-hidden rounded-full bg-zinc-800">
              <View
                className="h-2 rounded-full bg-accent"
                style={{ width: `${(totals[group] / max) * 100}%` }}
              />
            </View>
            <Text className="w-9 text-right text-sm font-semibold text-zinc-50 tabular-nums">
              {formatSets(totals[group])}
            </Text>
          </View>
        ))}
      </View>
      <Muted className="mt-3 text-xs">
        Working sets of finished workouts. A set also counts half for each
        secondary muscle group.
      </Muted>
    </Card>
  );
}
