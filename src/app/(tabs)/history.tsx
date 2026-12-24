import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useMemo } from "react";
import { FlatList, Pressable, Text, View } from "react-native";
import { MuscleSetsCard } from "@/components/muscle-sets-card";
import { TrainingCalendar } from "@/components/training-calendar";
import { EmptyState, Label, Muted } from "@/components/ui";
import { formatDateTime, formatWeight, sessionSetCounts, sessionVolume } from "@/domain";
import { formatDuration, groupSessionsByWeek, weekHeading } from "@/progress";
import type { Session } from "@/types";
import { useAppStore } from "@/store";
import { useNowOnFocus } from "@/use-now";

/** One row of the flat history list: a week heading or a finished workout. */
type HistoryRow =
  | { kind: "week"; key: string; label: string; first: boolean }
  | {
      kind: "session";
      key: string;
      session: Session;
      /** Not the first workout of its week, so it gets a divider above it. */
      divided: boolean;
    };

/** Flattens the weeks into rows, so the list can render only what is on screen. */
function historyRows(weeks: ReturnType<typeof groupSessionsByWeek>, now: number): HistoryRow[] {
  const rows: HistoryRow[] = [];
  weeks.forEach((week, w) => {
    rows.push({
      kind: "week",
      key: `week-${week.weekStart}`,
      label: weekHeading(week.weekStart, now),
      first: w === 0,
    });
    week.sessions.forEach((session, i) => {
      rows.push({ kind: "session", key: session.id, session, divided: i > 0 });
    });
  });
  return rows;
}

export default function HistoryScreen() {
  const sessions = useAppStore((s) => s.sessions);
  const exercises = useAppStore((s) => s.exercises);
  const unit = useAppStore((s) => s.unit);
  const now = useNowOnFocus();
  const weeks = useMemo(() => groupSessionsByWeek(sessions), [sessions]);
  const rows = useMemo(() => historyRows(weeks, now), [weeks, now]);

  return (
    <View className="flex-1 bg-zinc-950">
      <FlatList
        data={rows}
        keyExtractor={(row) => row.key}
        contentContainerClassName="p-4"
        ListHeaderComponent={
          weeks.length > 0 ? (
            <View className="mb-5 gap-3">
              <TrainingCalendar sessions={sessions} now={now} />
              <MuscleSetsCard sessions={sessions} exercises={exercises} now={now} />
            </View>
          ) : null
        }
        ListEmptyComponent={
          <EmptyState
            icon="time-outline"
            message="No completed sessions yet. Finished workouts will appear here."
          />
        }
        renderItem={({ item }) =>
          item.kind === "week" ? (
            <Label className={`mx-1 mb-1 ${item.first ? "" : "mt-5"}`}>{item.label}</Label>
          ) : (
            <Pressable
              onPress={() => router.push(`/session/${item.session.id}`)}
              className={`mx-1 rounded-lg px-2 active:bg-zinc-900 ${
                item.divided ? "border-t border-white/[0.06]" : ""
              }`}
            >
              <View className="flex-row items-center justify-between py-4">
                <View className="min-w-0 flex-1">
                  <Text className="text-base font-semibold text-zinc-50" numberOfLines={1}>
                    {item.session.dayName ?? "Workout"}
                  </Text>
                  <Muted className="mt-0.5">
                    {formatDateTime(item.session.endedAt ?? item.session.startedAt)}
                  </Muted>
                  <Muted className="mt-0.5 tabular-nums">
                    {formatDuration(
                      (item.session.endedAt ?? item.session.startedAt) - item.session.startedAt,
                    )}{" "}
                    · {sessionSetCounts(item.session).done} sets ·{" "}
                    {formatWeight(sessionVolume(item.session, unit), unit)}
                  </Muted>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#52525b" />
              </View>
            </Pressable>
          )
        }
      />
    </View>
  );
}
