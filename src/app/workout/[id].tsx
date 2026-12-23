import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import { SessionExerciseCard } from "@/components/session-exercise-card";
import { ReadinessSheet } from "@/components/readiness-sheet";
import {
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Label,
  LoadingState,
  Muted,
} from "@/components/ui";
import {
  DEFAULT_REST_SECONDS,
  convertWeight,
  exerciseRecommendation,
  formatDateTime,
  formatRestDuration,
  formatWeight,
  lastPerformanceFor,
  matchingPrevSet,
  progressionIncrement,
  readinessStatus,
  roundWarmupWeight,
  sessionVolume,
} from "@/domain";
import type { RecommendationAction } from "@/domain";
import { useAppStore, useStoreHydrated } from "@/store";
import type { SessionExercise } from "@/types";

export default function WorkoutScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();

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
  const setReadiness = useAppStore((s) => s.setReadiness);

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);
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

  if (!hydrated) return <LoadingState />;
  if (!session) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Session not found.</Muted>
      </View>
    );
  }

  const exerciseById = (exerciseId: string) =>
    exercises.find((e) => e.id === exerciseId);

  const readiness = session.readiness ?? null;
  const readinessState = readinessStatus(readiness);
  const readinessLabel =
    readinessState === "ready"
      ? "Ready"
      : readinessState === "reduced"
        ? "Reduced readiness"
        : readinessState === "low"
          ? "Low readiness"
          : "Not checked in";
  const readinessColor =
    readinessState === "ready"
      ? "text-accent"
      : readinessState === "reduced"
        ? "text-amber-400"
        : readinessState === "low"
          ? "text-red-400"
          : "text-zinc-50";
  const readinessSummary = readiness
    ? [
        `Sleep ${readiness.sleep}`,
        readiness.soreness === "none"
          ? "No soreness"
          : `${readiness.soreness} soreness${
              readiness.soreMuscles.length
                ? ` (${readiness.soreMuscles.join(", ")})`
                : ""
            }`,
        `Nutrition ${readiness.nutrition}`,
        `Pre-workout ${readiness.preWorkoutMeal ? "yes" : "no"}`,
        `Stress ${readiness.stress}`,
      ].join(" · ")
    : null;

  const recommendations = session.exercises.map((entry) => {
    const previousEntry = lastPerformanceFor(
      entry.exerciseId,
      sessions,
      session.startedAt,
      entry.machineBrand,
    );
    const previousSession = previousEntry
      ? sessions.find((s) =>
          s.exercises.some((e) => e.id === previousEntry.id),
        )
      : null;
    const beforePreviousEntry = previousSession
      ? lastPerformanceFor(
          entry.exerciseId,
          sessions,
          previousSession.startedAt,
          entry.machineBrand,
        )
      : null;
    const exercise = exerciseById(entry.exerciseId);
    return {
      entry,
      exercise,
      previousEntry,
      recommendation: exerciseRecommendation({
        currentEntry: entry,
        previousEntry,
        beforePreviousEntry,
        muscleGroup: exercise?.muscleGroup,
        readiness,
        unit,
      }),
    };
  });

  const applyRecommendation = (
    entry: SessionExercise,
    action: RecommendationAction,
    previousEntry: SessionExercise | null,
  ) => {
    const working = entry.sets
      .map((set, index) => ({ set, index }))
      .filter(({ set }) => set.type !== "warmup");
    const muscleGroup = exerciseById(entry.exerciseId)?.muscleGroup;
    const baseWeight = (set: SessionExercise["sets"][number], index: number) => {
      if (set.weight > 0) return set.weight;
      const prevSet = previousEntry
        ? matchingPrevSet(entry.sets, index, previousEntry.sets)
        : null;
      return prevSet ? convertWeight(prevSet.weight, prevSet.unit, set.unit) : 0;
    };

    if (action === "progress") {
      if (!previousEntry) return;
      for (const { set, index } of working) {
        const base = baseWeight(set, index);
        if (base > 0) {
          updateSet(session.id, entry.id, set.id, {
            weight: base + progressionIncrement(muscleGroup, set.unit),
          });
        }
      }
      return;
    }

    if (action === "maintain") {
      if (!previousEntry) return;
      for (const { set, index } of working) {
        const prevSet = matchingPrevSet(entry.sets, index, previousEntry.sets);
        if (prevSet) {
          updateSet(session.id, entry.id, set.id, {
            weight: prevSet.weight,
            unit: prevSet.unit,
          });
        }
      }
      return;
    }

    for (const { set, index } of working) {
      const base = baseWeight(set, index);
      if (base > 0) {
        updateSet(session.id, entry.id, set.id, {
          weight: roundWarmupWeight(base * 0.9, set.unit),
        });
      }
    }
    if (working.length > 1) {
      removeSet(session.id, entry.id, working[working.length - 1].set.id);
    }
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

        <View className="flex-row items-center gap-3 border-b border-line pb-2">
          <View
            // Fixed radius: rounded-full follows the Sharp corners setting.
            style={{ borderRadius: 9999 }}
            className={`h-2 w-2 ${readiness ? "bg-accent" : "bg-zinc-600"}`}
          />
          <View className="flex-1">
            <Text
              className={`text-sm font-semibold ${
                readiness ? readinessColor : "text-zinc-50"
              }`}
            >
              {readiness ? readinessLabel : "How are you feeling today?"}
            </Text>
            <Muted className="mt-0.5 text-xs">
              {readinessSummary ??
                "A few quick answers tune today's recommendations. Optional."}
            </Muted>
          </View>
          <Button
            title={readiness ? "Edit" : "Add check-in"}
            size="sm"
            variant="ghost"
            onPress={() => setReadinessOpen(true)}
          />
        </View>

        {session.exercises.length > 0 && (
          <Card>
            <Label>Today&apos;s recommendations</Label>
            {recommendations.map(
              ({ entry, exercise, previousEntry, recommendation }) => (
                <View
                  key={entry.id}
                  className="mt-3 flex-row items-center justify-between gap-3"
                >
                  <View className="flex-1">
                    <Text className="text-sm font-semibold text-zinc-100">
                      {exercise?.name ?? "Unknown exercise"}
                    </Text>
                    <Text className="mt-0.5 text-xs text-zinc-400">
                      {recommendation.title}. {recommendation.detail}
                    </Text>
                  </View>
                  {recommendation.action &&
                    (previousEntry || recommendation.action === "reduce") && (
                      <Button
                        title="Apply"
                        size="sm"
                        variant="secondary"
                        onPress={() =>
                          applyRecommendation(
                            entry,
                            recommendation.action!,
                            previousEntry,
                          )
                        }
                      />
                    )}
                </View>
              ),
            )}
          </Card>
        )}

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
              updateSet(session.id, entry.id, setId, patch);
            }}
            onChangeMeta={(patch) =>
              updateSessionExercise(session.id, entry.id, patch)
            }
            onRemoveSet={(setId) => removeSet(session.id, entry.id, setId)}
            onAddSet={(type) => addSet(session.id, entry.id, type)}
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

      {readinessOpen && (
        <ReadinessSheet
          value={session.readiness ?? null}
          onSave={(readiness) => setReadiness(session.id, readiness)}
          onClose={() => setReadinessOpen(false)}
        />
      )}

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
