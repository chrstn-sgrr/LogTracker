import { Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  LoadingState,
  Muted,
  NameDialog,
  Title,
} from "@/components/ui";
import { formatDaysAgo, lastDoneAt, routineDayAction } from "@/domain";
import { useAppStore, useStoreHydrated } from "@/store";

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();
  const folder = useAppStore((s) => s.folders.find((f) => f.id === id));
  const allWorkouts = useAppStore((s) => s.templateWorkouts);
  const workouts = allWorkouts.filter((w) => w.folderId === id);
  const renameFolder = useAppStore((s) => s.renameFolder);
  const deleteFolder = useAppStore((s) => s.deleteFolder);
  const addTemplateWorkout = useAppStore((s) => s.addTemplateWorkout);
  const duplicateTemplateWorkout = useAppStore((s) => s.duplicateTemplateWorkout);
  const moveTemplateWorkout = useAppStore((s) => s.moveTemplateWorkout);
  const sessions = useAppStore((s) => s.sessions);
  const startSessionFromTemplate = useAppStore(
    (s) => s.startSessionFromTemplate,
  );
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const activeSession = useAppStore((s) =>
    s.sessions.find((x) => x.id === s.activeSessionId),
  );
  const [blockedDay, setBlockedDay] = useState<string | null>(null);

  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [dayCreateOpen, setDayCreateOpen] = useState(false);

  if (!hydrated) return <LoadingState />;
  if (!folder) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Folder not found.</Muted>
      </View>
    );
  }

  const handleDelete = () => setConfirmDeleteOpen(true);

  const handleConfirmNewDay = (name: string) => {
    const newId = addTemplateWorkout(folder.id, name);
    setDayCreateOpen(false);
    router.push(`/template/${newId}`);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Title>{folder.name}</Title>
            <Muted className="mt-1 tabular-nums">
              {workouts.length} {workouts.length === 1 ? "day" : "days"}
            </Muted>
          </View>
          <View className="flex-row gap-2">
            <IconButton icon="pencil" size="sm" label="Rename routine" onPress={() => setRenameOpen(true)} />
            <IconButton icon="trash-outline" size="sm" label="Delete routine" onPress={handleDelete} />
          </View>
        </View>

        {workouts.length === 0 ? (
          <EmptyState icon="calendar-outline" message="No days yet. Add one below." />
        ) : (
          <View>
            {workouts.map((workout, i) => {
              const lastDone = lastDoneAt(sessions, workout.id);
              return (
                <View
                  key={workout.id}
                  className={`py-4 ${i > 0 ? "border-t border-white/[0.06]" : ""}`}
                >
                  <View className="flex-row items-center gap-2">
                    <Pressable
                      onPress={() => router.push(`/template/${workout.id}`)}
                      className="flex-1 active:opacity-60"
                    >
                      <Text className="text-base font-semibold text-zinc-50">
                        {workout.name}
                      </Text>
                      <Muted className="mt-0.5 tabular-nums">
                        {workout.exercises.length}{" "}
                        {workout.exercises.length === 1 ? "exercise" : "exercises"}
                        {" · "}
                        {lastDone === null
                          ? "Not done yet"
                          : `Done ${formatDaysAgo(lastDone)}`}
                      </Muted>
                    </Pressable>
                    <Button
                      title={
                        routineDayAction(activeSession, workout.id) === "continue"
                          ? "Continue"
                          : "Start"
                      }
                      variant="secondary"
                      size="sm"
                      onPress={() => {
                        const action = routineDayAction(activeSession, workout.id);
                        if (action === "blocked") setBlockedDay(workout.name);
                        else if (action === "continue" && activeSessionId)
                          router.push(`/workout/${activeSessionId}`);
                        else
                          router.push(
                            `/workout/${startSessionFromTemplate(workout.id)}`,
                          );
                      }}
                    />
                  </View>
                  <View className="mt-2 flex-row gap-1">
                    <IconButton
                      icon="arrow-up"
                      size="sm"
                      dim
                      label={`Move ${workout.name} up`}
                      onPress={() => moveTemplateWorkout(workout.id, -1)}
                    />
                    <IconButton
                      icon="arrow-down"
                      size="sm"
                      dim
                      label={`Move ${workout.name} down`}
                      onPress={() => moveTemplateWorkout(workout.id, 1)}
                    />
                    <IconButton
                      icon="copy-outline"
                      size="sm"
                      dim
                      label={`Duplicate ${workout.name}`}
                      onPress={() => duplicateTemplateWorkout(workout.id)}
                    />
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <Button
          title="New day"
          className="w-full self-stretch"
          onPress={() => setDayCreateOpen(true)}
        />
      </ScrollView>

      <NameDialog
        visible={renameOpen}
        title="Rename routine"
        initialValue={folder.name}
        onCancel={() => setRenameOpen(false)}
        onConfirm={(name) => {
          renameFolder(folder.id, name);
          setRenameOpen(false);
        }}
      />

      <NameDialog
        visible={dayCreateOpen}
        title="New day"
        placeholder="Day name, e.g. Push"
        confirmLabel="Create"
        onCancel={() => setDayCreateOpen(false)}
        onConfirm={handleConfirmNewDay}
      />

      <ConfirmDialog
        visible={blockedDay !== null}
        title="Workout in progress"
        message={`Finish or discard your open workout before starting ${blockedDay ?? "another day"}.`}
        confirmLabel="Open workout"
        onCancel={() => setBlockedDay(null)}
        onConfirm={() => {
          setBlockedDay(null);
          if (activeSessionId) router.push(`/workout/${activeSessionId}`);
        }}
      />

      <ConfirmDialog
        visible={confirmDeleteOpen}
        title="Delete routine"
        message={`Delete “${folder.name}” and its days?`}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          deleteFolder(folder.id);
          router.back();
        }}
      />
    </View>
  );
}
