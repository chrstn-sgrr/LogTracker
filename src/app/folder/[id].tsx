import { Alert, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Button, Card, Input, Label, Muted, Title } from "@/components/ui";
import { useAppStore } from "@/store";

export default function FolderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const folder = useAppStore((s) => s.folders.find((f) => f.id === id));
  const workouts = useAppStore((s) =>
    s.templateWorkouts.filter((w) => w.folderId === id),
  );
  const renameFolder = useAppStore((s) => s.renameFolder);
  const deleteFolder = useAppStore((s) => s.deleteFolder);
  const addTemplateWorkout = useAppStore((s) => s.addTemplateWorkout);

  const [renameOpen, setRenameOpen] = useState(false);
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

  const handleDelete = () => {
    Alert.alert("Delete folder", `Delete “${folder.name}” and its workouts?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          deleteFolder(folder.id);
          router.back();
        },
      },
    ]);
  };

  const handleNewWorkout = () => {
    const newId = addTemplateWorkout(folder.id, "New workout");
    router.push(`/template/${newId}`);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View className="flex-row items-start justify-between">
          <View className="flex-1">
            <Label>Folder</Label>
            <Title className="mt-1">{folder.name}</Title>
            <Muted className="mt-1 tabular-nums">
              {workouts.length} workouts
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
            <Muted className="mt-1">No workouts yet. Add one below.</Muted>
          </Card>
        ) : (
          <View>
            {workouts.map((workout, i) => (
              <Pressable
                key={workout.id}
                onPress={() => router.push(`/template/${workout.id}`)}
                className={`flex-row items-center justify-between py-4 ${
                  i > 0 ? "border-t border-zinc-800/60" : ""
                } active:bg-zinc-900`}
              >
                <View className="flex-1">
                  <Text className="text-base font-bold text-zinc-50">
                    {workout.name}
                  </Text>
                  <Muted className="mt-0.5 tabular-nums">
                    {workout.exercises.length} exercises
                  </Muted>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#3f3f46" />
              </Pressable>
            ))}
          </View>
        )}

        <Button
          title="New workout"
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
            <Label>Rename folder</Label>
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
    </View>
  );
}
