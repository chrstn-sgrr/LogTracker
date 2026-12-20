import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SessionExerciseCard } from "@/components/session-exercise-card";
import { Button, ConfirmDialog, EmptyState, Label, Muted } from "@/components/ui";
import {
  DEFAULT_REST_SECONDS,
  formatDateTime,
  formatRestDuration,
  formatWeight,
  lastPerformanceFor,
  sessionVolume,
} from "@/domain";
import { useAppStore } from "@/store";

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const session = useAppStore((s) => s.sessions.find((x) => x.id === id));
  const exercises = useAppStore((s) => s.exercises);
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const removeExerciseFromSession = useAppStore(
    (s) => s.removeExerciseFromSession,
  );
  const addSet = useAppStore((s) => s.addSet);
  const updateSet = useAppStore((s) => s.updateSet);
  const updateSessionExercise = useAppStore((s) => s.updateSessionExercise);
  const removeSet = useAppStore((s) => s.removeSet);
  const finishSession = useAppStore((s) => s.finishSession);
  const discardSession = useAppStore((s) => s.discardSession);

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [restEndsAt, setRestEndsAt] = useState<number | null>(null);
  const [restRemaining, setRestRemaining] = useState(0);

  useEffect(() => {
    if (restEndsAt === null) return;
    const id = setInterval(() => {
      const remaining = Math.max(
        0,
        Math.ceil((restEndsAt - Date.now()) / 1000),
      );
      setRestRemaining(remaining);
      if (remaining <= 0) {
        setRestEndsAt(null);
        clearInterval(id);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [restEndsAt]);

  useEffect(() => {
    if (session && session.endedAt !== null) {
      router.replace("/(tabs)");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.endedAt]);

  if (!session) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Session not found.</Muted>
      </View>
    );
  }

  const exerciseById = (exerciseId: string) =>
    exercises.find((e) => e.id === exerciseId);

  const markDone = (sessionId: string, sessionExerciseId: string, setId: string, patch: Parameters<typeof updateSet>[3]) => {
    updateSet(sessionId, sessionExerciseId, setId, patch);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View>
          <Muted>{formatDateTime(session.startedAt)}</Muted>
          <View className="mt-1 flex-row items-baseline gap-2">
            <Text className="text-3xl font-bold text-zinc-50 tabular-nums">
              {formatWeight(sessionVolume(session, unit), unit)}
            </Text>
            <Label>volume</Label>
          </View>
        </View>

        {restEndsAt !== null && (
          <View className="rounded-2xl border border-accent/30 bg-accent/10 p-4">
            <Label>Rest</Label>
            <View className="mt-1 flex-row items-center justify-between">
              <Text className="text-3xl font-bold text-accent tabular-nums">
                {formatRestDuration(restRemaining)}
              </Text>
              <Pressable
                onPress={() => setRestEndsAt(null)}
                className="rounded-xl px-4 py-2 active:bg-white/10"
              >
                <Text className="text-sm font-semibold text-zinc-100">Skip</Text>
              </Pressable>
            </View>
          </View>
        )}

        {session.exercises.length === 0 && (
          <EmptyState
            icon="barbell-outline"
            message="Add exercises to start logging sets."
          />
        )}

        {session.exercises.map((entry) => (
          <SessionExerciseCard
            key={entry.id}
            entry={entry}
            exercise={exerciseById(entry.exerciseId)}
            prevPerformance={lastPerformanceFor(
              entry.exerciseId,
              sessions,
              session.startedAt,
              entry.machineBrand,
            )}
            editable
            onChangeSet={(setId, patch) => {
              const target = entry.sets.find((s) => s.id === setId);
              if (patch.done === true && !target?.done) {
                const restSeconds =
                  entry.restSeconds && entry.restSeconds > 0
                    ? entry.restSeconds
                    : DEFAULT_REST_SECONDS;
                setRestEndsAt(Date.now() + restSeconds * 1000);
                setRestRemaining(restSeconds);
              }
              markDone(session.id, entry.id, setId, patch);
            }}
            onChangeMeta={(patch) =>
              updateSessionExercise(session.id, entry.id, patch)
            }
            onRemoveSet={(setId) => removeSet(session.id, entry.id, setId)}
            onAddSet={(warmup) => addSet(session.id, entry.id, warmup)}
            onRemoveExercise={() =>
              removeExerciseFromSession(session.id, entry.id)
            }
          />
        ))}

        <Button
          title="Add exercise"
          variant="secondary"
          className="w-full self-stretch"
          onPress={() =>
            router.push(`/exercise-picker?sessionId=${session.id}`)
          }
        />

        <View className="mt-2 gap-3">
          <Button title="Finish workout" className="w-full self-stretch" onPress={() => {
            const completedSets = session.exercises.reduce(
              (count, entry) => count + entry.sets.filter((s) => s.done).length,
              0,
            );
            if (completedSets === 0) {
              setConfirmFinishOpen(true);
              return;
            }
            finishSession(session.id);
            router.replace("/(tabs)");
          }} />
          <Button
            title="Discard workout"
            variant="destructive"
            className="w-full self-stretch"
            onPress={() => setConfirmDiscardOpen(true)}
          />
        </View>
      </ScrollView>

      <ConfirmDialog
        visible={confirmFinishOpen}
        title="Finish workout"
        message="No completed sets yet. Finish anyway?"
        confirmLabel="Finish"
        onCancel={() => setConfirmFinishOpen(false)}
        onConfirm={() => {
          setConfirmFinishOpen(false);
          finishSession(session.id);
          router.replace("/(tabs)");
        }}
      />

      <ConfirmDialog
        visible={confirmDiscardOpen}
        title="Discard workout"
        message="Discard this workout? All logged sets will be lost."
        confirmLabel="Discard"
        onCancel={() => setConfirmDiscardOpen(false)}
        onConfirm={() => {
          setConfirmDiscardOpen(false);
          discardSession(session.id);
          router.replace("/(tabs)");
        }}
      />
    </View>
  );
}
