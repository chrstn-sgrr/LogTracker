import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, Label } from "@/components/ui";
import type { Session } from "@/types";
import { dayKey, monthGrid, trainingDays, weeksInARow } from "@/training-stats";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Month grid with a dot-filled day for each workout day and the weeks-in-a-row count. */
export function TrainingCalendar({
  sessions,
  now,
}: {
  sessions: Session[];
  now: number;
}) {
  const today = new Date(now);
  const [offset, setOffset] = useState(0);
  const shown = new Date(today.getFullYear(), today.getMonth() + offset, 1);
  const days = trainingDays(sessions);
  const grid = monthGrid(shown.getFullYear(), shown.getMonth(), days);
  const streak = weeksInARow(sessions, now);
  const todayKey = dayKey(now);
  const monthName = shown.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const inMonth = grid.flat().filter((c) => c.inMonth && c.workouts > 0).length;

  return (
    <Card>
      <View className="flex-row items-center justify-between">
        <View>
          <Label>Training</Label>
          <Text className="mt-1 text-base font-semibold text-zinc-50 tabular-nums">
            {streak} {streak === 1 ? "week" : "weeks"} in a row
          </Text>
        </View>
        <View className="flex-row items-center gap-1">
          <Pressable
            onPress={() => setOffset(offset - 1)}
            accessibilityRole="button"
            accessibilityLabel="Previous month"
            className="h-11 w-11 items-center justify-center rounded-lg active:bg-zinc-800"
          >
            <Ionicons name="chevron-back" size={18} color="#a1a1aa" />
          </Pressable>
          <Pressable
            onPress={() => setOffset(offset + 1)}
            disabled={offset >= 0}
            accessibilityRole="button"
            accessibilityLabel="Next month"
            className={`h-11 w-11 items-center justify-center rounded-lg active:bg-zinc-800 ${
              offset >= 0 ? "opacity-30" : ""
            }`}
          >
            <Ionicons name="chevron-forward" size={18} color="#a1a1aa" />
          </Pressable>
        </View>
      </View>
      <Text className="mt-2 text-sm text-zinc-300">
        {monthName} · {inMonth} {inMonth === 1 ? "day" : "days"} trained
      </Text>
      <View className="mt-2 flex-row">
        {WEEKDAYS.map((d, i) => (
          <Text key={i} className="flex-1 text-center text-[11px] text-zinc-500">
            {d}
          </Text>
        ))}
      </View>
      {grid.map((week, w) => (
        <View key={w} className="mt-1 flex-row">
          {week.map((cell) => (
            <View
              key={cell.key}
              accessibilityLabel={
                cell.workouts > 0 ? `${cell.key}, workout` : cell.key
              }
              className="flex-1 items-center"
            >
              <View
                className={`h-9 w-9 items-center justify-center rounded-full ${
                  cell.workouts > 0 && cell.inMonth ? "bg-accent" : ""
                } ${cell.key === todayKey ? "border border-zinc-400" : ""}`}
              >
                <Text
                  className={`text-sm tabular-nums ${
                    !cell.inMonth
                      ? "text-zinc-700"
                      : cell.workouts > 0
                        ? "font-bold text-zinc-950"
                        : "text-zinc-300"
                  }`}
                >
                  {cell.day}
                </Text>
              </View>
            </View>
          ))}
        </View>
      ))}
    </Card>
  );
}
