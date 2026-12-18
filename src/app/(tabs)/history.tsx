import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { EmptyState, Muted } from "@/components/ui";
import { formatDateTime, formatWeight, sessionVolume } from "@/domain";
import { useAppStore } from "@/store";

export default function HistoryScreen() {
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const completed = sessions.filter((s) => s.endedAt !== null);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="p-4">
        {completed.length === 0 && (
          <EmptyState
            icon="time-outline"
            message="No completed sessions yet. Finished workouts will appear here."
          />
        )}
        {completed.map((session, i) => (
          <Pressable
            key={session.id}
            onPress={() => router.push(`/session/${session.id}`)}
            className={`mx-1 rounded-lg px-2 active:bg-zinc-900 ${
              i > 0 ? "border-t border-white/[0.06]" : ""
            }`}
          >
            <View className="flex-row items-center justify-between py-4">
              <View className="flex-1">
                <Text className="text-base font-semibold text-zinc-50">
                  {formatDateTime(session.endedAt ?? session.startedAt)}
                </Text>
                <Muted className="mt-0.5 tabular-nums">
                  {session.exercises.length} exercises ·{" "}
                  {formatWeight(sessionVolume(session, unit), unit)}
                </Muted>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#52525b" />
            </View>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
