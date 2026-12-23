import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  Input,
  Label,
  LoadingState,
  Muted,
  Title,
} from "@/components/ui";
import { routineDayAction } from "@/domain";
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
  // Day creation is a draft until confirmed: backing out writes nothing.
  const [dayCreateOpen, setDayCreateOpen] = useState(false);
  const [dayName, setDayName] = useState("");
  const [renameValue, setRenameValue] = useState(folder?.name ?? "");

  if (!hydrated) return <LoadingState />;
  if (!folder) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Folder not found.</Muted>
      </View>
    );
  }

  const openRename = () => {
    setRenameValue(folder.name);
    setRenameOpen(true);
  };

  const handleDelete = () => setConfirmDeleteOpen(true);

  const handleNewWorkout = () => {
    setDayName("");
    setDayCreateOpen(true);
  };

  const handleConfirmNewDay = () => {
    const trimmed = dayName.trim();
    if (!trimmed) return;
    const newId = addTemplateWorkout(folder.id, trimmed);
    setDayCreateOpen(false);
    setDayName("");
    router.push(`/template/${newId}`);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Label>Routine</Label>
            <Title className="mt-1">{folder.name}</Title>
            <Muted className="mt-1 tabular-nums">
              {workouts.length} {workouts.length === 1 ? "day" : "days"}
            </Muted>
          </View>
          <View className="flex-row gap-2">
            <IconButton icon="pencil" size="sm" onPress={openRename} />
            <IconButton icon="trash-outline" size="sm" onPress={handleDelete} />
          </View>
        </View>

        {workouts.length === 0 ? (
          <EmptyState icon="calendar-outline" message="No days yet. Add one below." />
        ) : (
          <View>
            {workouts.map((workout, i) => (
              <View
                key={workout.id}
                className={`flex-row items-center gap-2 py-4 ${
                  i > 0 ? "border-t border-white/[0.06]" : ""
                }`}
              >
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
                  </Muted>
                </Pressable>
                <Button
                  title={
                    routineDayAction(activeSession, workout.id) === "continue"
                      ? "Continue"
                      : "Start"
                  }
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
            ))}
          </View>
        )}

        <Button
          title="New day"
          className="w-full self-stretch"
          onPress={handleNewWorkout}
        />
      </ScrollView>

      <Modal visible={renameOpen} transparent animationType="fade">
        <View className="flex-1 items-center justify-center p-4">
          <Pressable
            className="absolute inset-0 bg-black/70"
            onPress={() => setRenameOpen(false)}
          />
          <View className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
            <Title>Rename routine</Title>
            <Input
              className="mt-3"
              value={renameValue}
              onChangeText={setRenameValue}
              autoFocus
            />
            <View className="mt-4 flex-row gap-2">
              <Button
                title="Cancel"
                variant="secondary"
                className="flex-1 self-stretch"
                onPress={() => setRenameOpen(false)}
              />
              <Button
                title="Save"
                className="flex-1 self-stretch"
                onPress={() => {
                  renameFolder(folder.id, renameValue);
                  setRenameOpen(false);
                }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={dayCreateOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setDayCreateOpen(false)}
      >
        <View className="flex-1 items-center justify-center p-4">
          <Pressable
            className="absolute inset-0 bg-black/70"
            onPress={() => setDayCreateOpen(false)}
          />
          <View className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
            <Title>New day</Title>
            <Input
              className="mt-3"
              value={dayName}
              onChangeText={setDayName}
              placeholder="Day name, e.g. Push"
              autoFocus
              onSubmitEditing={handleConfirmNewDay}
            />
            <View className="mt-4 flex-row gap-2">
              <Button
                title="Cancel"
                variant="secondary"
                className="flex-1 self-stretch"
                onPress={() => setDayCreateOpen(false)}
              />
              <Button
                title="Create"
                className="flex-1 self-stretch"
                disabled={dayName.trim().length === 0}
                onPress={handleConfirmNewDay}
              />
            </View>
          </View>
        </View>
      </Modal>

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
