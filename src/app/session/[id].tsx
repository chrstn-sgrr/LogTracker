import { useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";
import { FinishedExerciseCard } from "@/components/finished-exercise-card";
import { Card, LoadingState, Muted, Title } from "@/components/ui";
import {
  formatDateTime,
  formatWeight,
  lastPerformanceFor,
  sessionVolume,
} from "@/domain";
import { useAppStore, useStoreHydrated } from "@/store";

export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();

  const session = useAppStore((s) => s.sessions.find((x) => x.id === id));
  const exercises = useAppStore((s) => s.exercises);
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);

  if (!hydrated) return <LoadingState />;
  if (!session) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Session not found.</Muted>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Card>
          <Title className="text-xl">
            {formatDateTime(session.endedAt ?? session.startedAt)}
          </Title>
          <Muted className="mt-1 tabular-nums">
            {session.exercises.length} exercises ·{" "}
            {formatWeight(sessionVolume(session, unit), unit)} volume
          </Muted>
        </Card>

        {session.exercises.map((entry) => (
          <FinishedExerciseCard
            key={entry.id}
            entry={entry}
            exercise={exercises.find((e) => e.id === entry.exerciseId)}
            prevPerformance={lastPerformanceFor(
              entry.exerciseId,
              sessions,
              session.startedAt,
              entry.machineBrand,
            )}
          />
        ))}
      </ScrollView>
    </View>
  );
}
