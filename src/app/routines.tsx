import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Button, EmptyState, NameDialog } from "@/components/ui";
import { useAppStore } from "@/store";

export default function RoutinesScreen() {
  const folders = useAppStore((s) => s.folders);
  const templateWorkouts = useAppStore((s) => s.templateWorkouts);
  const addFolder = useAppStore((s) => s.addFolder);

  const [createOpen, setCreateOpen] = useState(false);

  const handleConfirmCreate = (name: string) => {
    const newId = addFolder(name);
    setCreateOpen(false);
    router.push(`/folder/${newId}`);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-3 p-4">
        <Button
          title="New routine"
          className="w-full self-stretch"
          onPress={() => setCreateOpen(true)}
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

      <NameDialog
        visible={createOpen}
        title="New routine"
        placeholder="Routine name"
        confirmLabel="Create"
        onCancel={() => setCreateOpen(false)}
        onConfirm={handleConfirmCreate}
      />
    </View>
  );
}
