import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  Label,
  Muted,
  Title,
} from "@/components/ui";
import { useAppStore } from "@/store";

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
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

  const [renameOpen, setRenameOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  // Day creation is a draft until confirmed: backing out writes nothing.
  const [dayCreateOpen, setDayCreateOpen] = useState(false);
  const [dayName, setDayName] = useState("");
  const [renameValue, setRenameValue] = useState(folder?.name ?? "");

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
            <Pressable
              onPress={openRename}
              className="h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 active:bg-zinc-800"
            >
              <Ionicons name="pencil" size={16} color="#a1a1aa" />
            </Pressable>
            <Pressable
              onPress={handleDelete}
              className="h-10 w-10 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 active:bg-zinc-800"
            >
              <Ionicons name="trash-outline" size={16} color="#71717a" />
            </Pressable>
          </View>
        </View>

        {workouts.length === 0 ? (
          <Card>
            <Label>Empty</Label>
            <Muted className="mt-1">No days yet. Add one below.</Muted>
          </Card>
        ) : (
          <View>
            {workouts.map((workout, i) => (
              <View
                key={workout.id}
                className={`flex-row items-center gap-2 py-4 ${
                  i > 0 ? "border-t border-zinc-800/60" : ""
                }`}
              >
                <Pressable
                  onPress={() => router.push(`/template/${workout.id}`)}
                  className="flex-1 active:opacity-60"
                >
                  <Text className="text-base font-bold text-zinc-50">
                    {workout.name}
                  </Text>
                  <Muted className="mt-0.5 tabular-nums">
                    {workout.exercises.length} exercises
                  </Muted>
                </Pressable>
                <Pressable
                  onPress={() =>
                    router.push(
                      `/workout/${activeSessionId ?? startSessionFromTemplate(workout.id)}`,
                    )
                  }
                  className="rounded-lg bg-accent px-3 py-2 active:bg-lime-300"
                >
                  <Text className="text-sm font-bold text-zinc-950">
                    {activeSessionId ? "Continue" : "Start"}
                  </Text>
                </Pressable>
                <Ionicons name="chevron-forward" size={16} color="#3f3f46" />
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
          <View className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <Label>Rename routine</Label>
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
          <View className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
            <Label>New day</Label>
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
