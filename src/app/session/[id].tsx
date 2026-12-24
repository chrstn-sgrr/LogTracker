import { useCallback, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ScrollView, Text, TextInput, View } from "react-native";
import { shareText } from "@/backup-files";
import { workoutShareText } from "@/share-text";
import { FinishedExerciseCard } from "@/components/finished-exercise-card";
import { UndoBar } from "@/components/undo-bar";
import type { RemovedSet } from "@/components/undo-bar";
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
  bodyweightExerciseIds,
  formatClockTime,
  formatDateTime,
  formatWeight,
  lastPerformanceFor,
  resolveWorkoutTimes,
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
  const addFinishedSet = useAppStore((s) => s.addFinishedSet);
  const removeFinishedSet = useAppStore((s) => s.removeFinishedSet);
  const restoreSet = useAppStore((s) => s.restoreSet);
  const editFinishedTimes = useAppStore((s) => s.editFinishedTimes);
  const [removed, setRemoved] = useState<RemovedSet | null>(null);
  const dismissRemoved = useCallback(() => setRemoved(null), []);
  // Typed text stays as typed ("9:") until it parses; null follows the saved time.
  const [startDraft, setStartDraft] = useState<string | null>(null);
  const [endDraft, setEndDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const badges = useMemo(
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

  const finished = session.endedAt !== null;
  const startText = startDraft ?? formatClockTime(session.startedAt);
  const endText = endDraft ?? formatClockTime(session.endedAt ?? session.startedAt);
  const commitTimes = (nextStart: string, nextEnd: string) => {
    const times = resolveWorkoutTimes(session.startedAt, nextStart, nextEnd);
    if (times) editFinishedTimes(session.id, times.startedAt, times.endedAt);
  };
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
          {finished && editing && (
            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Label>Started (24 h)</Label>
                <TextInput
                  className="mt-1.5 h-12 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50 tabular-nums"
                  value={startText}
                  onChangeText={(text) => {
                    setStartDraft(text);
                    commitTimes(text, endText);
                  }}
                  placeholder="HH:MM"
                  placeholderTextColor="#52525b"
                  inputMode="numeric"
                  maxLength={5}
                  accessibilityLabel="Start time, 24 hour clock"
                />
              </View>
              <View className="flex-1">
                <Label>Ended (24 h)</Label>
                <TextInput
                  className="mt-1.5 h-12 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50 tabular-nums"
                  value={endText}
                  onChangeText={(text) => {
                    setEndDraft(text);
                    commitTimes(startText, text);
                  }}
                  placeholder="HH:MM"
                  placeholderTextColor="#52525b"
                  inputMode="numeric"
                  maxLength={5}
                  accessibilityLabel="End time, 24 hour clock"
                />
              </View>
            </View>
          )}
          {finished && (
            <Button
              title="Share as text"
              variant="secondary"
              className="mt-4 w-full self-stretch"
              onPress={async () => {
                try {
                  const result = await shareText(workoutShareText(session, exercises));
                  setShareNote(result === "copied" ? "Copied to the clipboard." : null);
                } catch {
                  setShareNote("Could not share this workout.");
                }
              }}
            />
          )}
          {shareNote && <Muted className="mt-2">{shareNote}</Muted>}
          {finished && (
            <Button
              title={editing ? "Done editing" : "Edit workout"}
              variant={editing ? "primary" : "secondary"}
              className="mt-2 w-full self-stretch"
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
            swappedFrom={
              entry.swappedFromExerciseId
                ? (exercises.find((e) => e.id === entry.swappedFromExerciseId)?.name ??
                  "planned exercise")
                : undefined
            }
            editing={editing}
            onChangeSet={(setId, patch) =>
              editFinishedSet(session.id, entry.id, setId, patch)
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
              removeFinishedSet(session.id, entry.id, setId);
            }}
            onAddSet={() => addFinishedSet(session.id, entry.id)}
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
