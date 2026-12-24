import { useCallback, useEffect, useMemo, useState } from "react";
import { useKeepAwake } from "expo-keep-awake";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, View } from "react-native";
import { RestBar } from "@/components/rest-bar";
import { UndoBar } from "@/components/undo-bar";
import type { RemovedSet } from "@/components/undo-bar";
import { LiveExerciseCard } from "@/components/live-exercise-card";
import { FinishSummarySheet } from "@/components/finish-summary-sheet";
import { ReadinessSheet } from "@/components/readiness-sheet";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  LoadingState,
  Muted,
} from "@/components/ui";
import {
  DEFAULT_REST_SECONDS,
  bodyweightExerciseIds,
  exerciseRecommendation,
  formatElapsed,
  formatWeight,
  lastPerformanceFor,
  readinessLabel,
  readinessStatus,
  readinessSummary,
  recommendationChanges,
  sessionSetCounts,
  sessionVolume,
} from "@/domain";
import type { RecommendationAction } from "@/domain";
import { setKindOf } from "@/set-kinds";
import { setDoneHaptic } from "@/rest-alerts";
import { sessionRecordBadges } from "@/progress";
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
  const moveExerciseInSession = useAppStore((s) => s.moveExerciseInSession);
  const addSet = useAppStore((s) => s.addSet);
  const updateSet = useAppStore((s) => s.updateSet);
  const updateSessionExercise = useAppStore((s) => s.updateSessionExercise);
  const removeSet = useAppStore((s) => s.removeSet);
  const restoreSet = useAppStore((s) => s.restoreSet);
  const [removed, setRemoved] = useState<RemovedSet | null>(null);
  const dismissRemoved = useCallback(() => setRemoved(null), []);
  const finishSession = useAppStore((s) => s.finishSession);
  const discardSession = useAppStore((s) => s.discardSession);
  const setReadiness = useAppStore((s) => s.setReadiness);

  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [readinessOpen, setReadinessOpen] = useState(false);
  const restEndsAt = useAppStore((s) => s.restEndsAt);
  const startRest = useAppStore((s) => s.startRest);
  useKeepAwake();

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (session && session.endedAt !== null) {
      router.replace("/(tabs)");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.endedAt]);

  const recordBadges = useMemo(
    () =>
      session
        ? sessionRecordBadges(session, sessions, bodyweightExerciseIds(exercises))
        : new Map(),
    [session, sessions, exercises],
  );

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
  const readinessColor =
    readinessState === "ready"
      ? "text-accent"
      : readinessState === "reduced"
        ? "text-amber-400"
        : readinessState === "low"
          ? "text-red-400"
          : "text-zinc-50";
  const setCounts = sessionSetCounts(session);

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
        kind: setKindOf(exercise),
      }),
    };
  });

  const applyRecommendation = (
    entry: SessionExercise,
    action: RecommendationAction,
    previousEntry: SessionExercise | null,
  ) => {
    const { updates, removeSetId } = recommendationChanges(
      entry,
      action,
      previousEntry,
      exerciseById(entry.exerciseId)?.muscleGroup,
      false,
      setKindOf(exerciseById(entry.exerciseId)),
    );
    for (const { setId, patch } of updates) {
      updateSet(session.id, entry.id, setId, patch);
    }
    if (removeSetId) removeSet(session.id, entry.id, removeSetId);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View>
          <Text className="text-2xl font-bold text-zinc-50" numberOfLines={1}>
            {session.dayName ?? "Workout"}
          </Text>
          <View className="mt-1 flex-row items-baseline gap-4">
            <Text className="text-3xl font-bold text-zinc-50 tabular-nums">
              {formatElapsed(now - session.startedAt)}
            </Text>
            <Text className="text-base font-semibold text-zinc-300 tabular-nums">
              {setCounts.done} of {setCounts.total} sets
            </Text>
          </View>
          <Muted className="mt-1 tabular-nums">
            {formatWeight(sessionVolume(session, unit), unit)} volume
          </Muted>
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
              {readiness ? readinessLabel(readinessState) : "How are you feeling today?"}
            </Text>
            <Muted className="mt-0.5 text-xs">
              {readiness
                ? readinessSummary(readiness)
                : "A few quick answers tune today's recommendations. Optional."}
            </Muted>
          </View>
          <Button
            title={readiness ? "Edit" : "Add check-in"}
            size="sm"
            variant="ghost"
            onPress={() => setReadinessOpen(true)}
          />
        </View>

        {session.exercises.length === 0 && (
          <EmptyState
            icon="barbell-outline"
            message="Add exercises to start logging sets."
          />
        )}

        {recommendations.map(
          ({ entry, exercise, previousEntry, recommendation }, i, all) => (
            <LiveExerciseCard
              key={entry.id}
              entry={entry}
              exercise={exercise}
              prevPerformance={previousEntry}
              recommendation={recommendation}
              onApplyRecommendation={() =>
                applyRecommendation(
                  entry,
                  recommendation.action!,
                  previousEntry,
                )
              }
              onMoveUp={
                i > 0
                  ? () => moveExerciseInSession(session.id, entry.id, -1)
                  : null
              }
              onMoveDown={
                i < all.length - 1
                  ? () => moveExerciseInSession(session.id, entry.id, 1)
                  : null
              }
              onChangeSet={(setId, patch) => {
                const target = entry.sets.find((s) => s.id === setId);
                if (patch.done === true && !target?.done) {
                  const restSeconds =
                    entry.restSeconds && entry.restSeconds > 0
                      ? entry.restSeconds
                      : DEFAULT_REST_SECONDS;
                  startRest(restSeconds);
                  setDoneHaptic();
                }
                updateSet(session.id, entry.id, setId, patch);
              }}
              onChangeMeta={(patch) =>
                updateSessionExercise(session.id, entry.id, patch)
              }
              onRemoveSet={(setId) => {
                const index = entry.sets.findIndex((s) => s.id === setId);
                if (index < 0) return;
                setRemoved({
                  sessionId: session.id,
                  entryId: entry.id,
                  set: entry.sets[index],
                  index,
                });
                removeSet(session.id, entry.id, setId);
              }}
              onAddSet={(type) => addSet(session.id, entry.id, type)}
              onRemoveExercise={() =>
                removeExerciseFromSession(session.id, entry.id)
              }
              onSwap={() =>
                router.push(
                  `/exercise-picker?swapSessionId=${session.id}&swapEntryId=${entry.id}`,
                )
              }
              swappedFrom={
                entry.swappedFromExerciseId
                  ? (exerciseById(entry.swappedFromExerciseId)?.name ?? "planned exercise")
                  : undefined
              }
              recordBadges={recordBadges}
            />
          ),
        )}

        <Button
          title="Add exercise"
          variant="secondary"
          className="w-full self-stretch"
          onPress={() =>
            router.push(`/exercise-picker?sessionId=${session.id}`)
          }
        />

        <View className="mt-2 gap-3">
          <Button
            title="Finish workout"
            className="w-full self-stretch"
            onPress={() => setFinishedAt(Date.now())}
          />
          <Button
            title="Discard workout"
            variant="destructive"
            className="w-full self-stretch"
            onPress={() => setConfirmDiscardOpen(true)}
          />
        </View>
      </ScrollView>

      {removed && removed.sessionId === session.id && (
        <UndoBar
          message="Set removed"
          onDismiss={dismissRemoved}
          onUndo={() => {
            restoreSet(removed.sessionId, removed.entryId, removed.set, removed.index);
            setRemoved(null);
          }}
        />
      )}
      {restEndsAt !== null && <RestBar endsAt={restEndsAt} />}

      {readinessOpen && (
        <ReadinessSheet
          value={session.readiness ?? null}
          onSave={(readiness) => setReadiness(session.id, readiness)}
          onClose={() => setReadinessOpen(false)}
        />
      )}

      {finishedAt !== null && (
        <FinishSummarySheet
          session={session}
          unit={unit}
          now={finishedAt}
          exercises={exercises}
          recordBadges={recordBadges}
          onSave={() => {
            setFinishedAt(null);
            finishSession(session.id);
            router.replace("/(tabs)");
          }}
          onDiscard={() => {
            setFinishedAt(null);
            discardSession(session.id);
            router.replace("/(tabs)");
          }}
          onClose={() => setFinishedAt(null)}
        />
      )}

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
