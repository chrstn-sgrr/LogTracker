import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { MuscleSetsCard } from "@/components/muscle-sets-card";
import { TrainingCalendar } from "@/components/training-calendar";
import { EmptyState, Label, Muted } from "@/components/ui";
import { formatDateTime, formatWeight, sessionSetCounts, sessionVolume } from "@/domain";
import { formatDuration, groupSessionsByWeek, weekHeading } from "@/progress";
import { useAppStore } from "@/store";
import { useNowOnFocus } from "@/use-now";

export default function HistoryScreen() {
  const sessions = useAppStore((s) => s.sessions);
  const exercises = useAppStore((s) => s.exercises);
  const unit = useAppStore((s) => s.unit);
  const now = useNowOnFocus();
  const weeks = groupSessionsByWeek(sessions);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="p-4">
        {weeks.length > 0 && (
          <View className="mb-5 gap-3">
            <TrainingCalendar sessions={sessions} now={now} />
            <MuscleSetsCard sessions={sessions} exercises={exercises} now={now} />
          </View>
        )}
        {weeks.length === 0 && (
          <EmptyState
            icon="time-outline"
            message="No completed sessions yet. Finished workouts will appear here."
          />
        )}
        {weeks.map((week, w) => (
          <View key={week.weekStart} className={w > 0 ? "mt-5" : ""}>
            <Label className="mx-1 mb-1">{weekHeading(week.weekStart, now)}</Label>
            {week.sessions.map((session, i) => {
              const endedAt = session.endedAt ?? session.startedAt;
              return (
                <Pressable
                  key={session.id}
                  onPress={() => router.push(`/session/${session.id}`)}
                  className={`mx-1 rounded-lg px-2 active:bg-zinc-900 ${
                    i > 0 ? "border-t border-white/[0.06]" : ""
                  }`}
                >
                  <View className="flex-row items-center justify-between py-4">
                    <View className="min-w-0 flex-1">
                      <Text
                        className="text-base font-semibold text-zinc-50"
                        numberOfLines={1}
                      >
                        {session.dayName ?? "Workout"}
                      </Text>
                      <Muted className="mt-0.5">{formatDateTime(endedAt)}</Muted>
                      <Muted className="mt-0.5 tabular-nums">
                        {formatDuration(endedAt - session.startedAt)} ·{" "}
                        {sessionSetCounts(session).done} sets ·{" "}
                        {formatWeight(sessionVolume(session, unit), unit)}
                      </Muted>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="#52525b" />
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
