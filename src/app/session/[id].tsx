import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { FinishedExerciseCard } from "@/components/finished-exercise-card";
import {
  Button,
  Card,
  ConfirmDialog,
  Label,
  LoadingState,
  Muted,
  Title,
} from "@/components/ui";
import {
  formatDateTime,
  formatWeight,
  lastPerformanceFor,
  sessionSetCounts,
  sessionVolume,
} from "@/domain";
import { formatDuration, sessionRecordBadges } from "@/progress";
import { useAppStore, useStoreHydrated } from "@/store";

export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();

  const session = useAppStore((s) => s.sessions.find((x) => x.id === id));
  const exercises = useAppStore((s) => s.exercises);
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const editFinishedSet = useAppStore((s) => s.editFinishedSet);
  const updateSessionExercise = useAppStore((s) => s.updateSessionExercise);
  const deleteFinishedSession = useAppStore((s) => s.deleteFinishedSession);
  const [editing, setEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const badges = useMemo(
    () => (session ? sessionRecordBadges(session, sessions) : new Map()),
    [session, sessions],
  );

  if (!hydrated) return <LoadingState />;
  if (!session) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Session not found.</Muted>
      </View>
    );
  }

  const finished = session.endedAt !== null;
  const counts = sessionSetCounts(session);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Card>
          <Title className="text-xl">{session.dayName ?? "Workout"}</Title>
          <Muted className="mt-1">
            {formatDateTime(session.endedAt ?? session.startedAt)}
          </Muted>
          <View className="mt-3 flex-row gap-4">
            {session.endedAt !== null && (
              <View>
                <Label>Time</Label>
                <Text className="mt-0.5 text-base font-semibold text-zinc-50 tabular-nums">
                  {formatDuration(session.endedAt - session.startedAt)}
                </Text>
              </View>
            )}
            <View>
              <Label>Sets</Label>
              <Text className="mt-0.5 text-base font-semibold text-zinc-50 tabular-nums">
                {counts.done}
              </Text>
            </View>
            <View>
              <Label>Volume</Label>
              <Text className="mt-0.5 text-base font-semibold text-zinc-50 tabular-nums">
                {formatWeight(sessionVolume(session, unit), unit)}
              </Text>
            </View>
            {badges.size > 0 && (
              <View>
                <Label>Records</Label>
                <Text className="mt-0.5 text-base font-semibold text-amber-300 tabular-nums">
                  {badges.size}
                </Text>
              </View>
            )}
          </View>
          {finished && (
            <Button
              title={editing ? "Done editing" : "Edit workout"}
              variant={editing ? "primary" : "secondary"}
              className="mt-4 w-full self-stretch"
              onPress={() => setEditing((value) => !value)}
            />
          )}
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
            recordBadges={badges}
            editing={editing}
            onChangeSet={(setId, patch) =>
              editFinishedSet(session.id, entry.id, setId, patch)
            }
            onChangeNotes={(notes) =>
              updateSessionExercise(session.id, entry.id, { notes })
            }
          />
        ))}

        {editing && (
          <Button
            title="Delete workout"
            variant="destructive"
            className="w-full self-stretch"
            onPress={() => setConfirmDeleteOpen(true)}
          />
        )}
      </ScrollView>

      <ConfirmDialog
        visible={confirmDeleteOpen}
        title="Delete workout"
        message={`Delete ${session.dayName ?? "this workout"} from ${formatDateTime(
          session.endedAt ?? session.startedAt,
        )}? Its sets leave your history and records.`}
        confirmLabel="Delete"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          deleteFinishedSession(session.id);
          if (router.canGoBack()) router.back();
          else router.replace("/(tabs)/history");
        }}
      />
    </View>
  );
}
