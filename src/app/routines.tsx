import { router } from "expo-router";
import { useState } from "react";
import { Modal, Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, EmptyState, Input, Title } from "@/components/ui";
import { useAppStore } from "@/store";

export default function RoutinesScreen() {
  const folders = useAppStore((s) => s.folders);
  const templateWorkouts = useAppStore((s) => s.templateWorkouts);
  const addFolder = useAppStore((s) => s.addFolder);

  // Creation is a draft until confirmed: backing out writes nothing.
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");

  const handleCreate = () => {
    setName("");
    setCreateOpen(true);
  };

  const handleConfirmCreate = () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    const newId = addFolder(trimmed);
    setCreateOpen(false);
    setName("");
    router.push(`/folder/${newId}`);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-3 p-4">
        <Button
          title="New routine"
          className="w-full self-stretch"
          onPress={handleCreate}
        />
        {folders.length === 0 && (
          <EmptyState
            icon="folder-outline"
            message="No routines yet. Create your first one above."
          />
        )}
        {folders.map((folder) => {
          const dayCount = templateWorkouts.filter(
            (w) => w.folderId === folder.id,
          ).length;
          return (
            <Pressable
              key={folder.id}
              onPress={() => router.push(`/folder/${folder.id}`)}
              className="flex-row items-center justify-between rounded-2xl border border-line bg-surface p-4 active:bg-zinc-800"
            >
              <View>
                <Text className="text-base font-semibold text-zinc-50">
                  {folder.name}
                </Text>
                <Text className="mt-0.5 text-sm text-zinc-400 tabular-nums">
                  {dayCount} {dayCount === 1 ? "day" : "days"}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#52525b" />
            </Pressable>
          );
        })}
      </ScrollView>

      <Modal
        visible={createOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCreateOpen(false)}
      >
        <View className="flex-1 items-center justify-center p-4">
          <Pressable
            className="absolute inset-0 bg-black/70"
            onPress={() => setCreateOpen(false)}
          />
          <View className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
            <Title>New routine</Title>
            <Input
              className="mt-3"
              value={name}
              onChangeText={setName}
              placeholder="Routine name"
              autoFocus
              onSubmitEditing={handleConfirmCreate}
            />
            <View className="mt-4 flex-row gap-2">
              <Button
                title="Cancel"
                variant="secondary"
                className="flex-1 self-stretch"
                onPress={() => setCreateOpen(false)}
              />
              <Button
                title="Create"
                className="flex-1 self-stretch"
                disabled={name.trim().length === 0}
                onPress={handleConfirmCreate}
              />
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
