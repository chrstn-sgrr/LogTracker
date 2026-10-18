import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Button, Card, Label, Muted, Title } from "@/components/ui";
import { formatDateTime, formatWeight, sessionVolume } from "@/domain";
import { useAppStore } from "@/store";

export default function LogScreen() {
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const startSession = useAppStore((s) => s.startSession);
  const folders = useAppStore((s) => s.folders);
  const templateWorkouts = useAppStore((s) => s.templateWorkouts);
  const addFolder = useAppStore((s) => s.addFolder);

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const lastSession = sessions.find((s) => s.endedAt !== null);

  const handleNewFolder = () => {
    const newId = addFolder("New folder");
    router.push(`/folder/${newId}`);
  };

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        {activeSession ? (
          <Card>
            <Label>In progress</Label>
            <Title className="mt-1">
              {formatDateTime(activeSession.startedAt)}
            </Title>
            <Muted className="mt-1 tabular-nums">
              {activeSession.exercises.length} exercises logged
            </Muted>
            <Button
              title="Continue workout"
              className="mt-4 w-full self-stretch"
              onPress={() => router.push(`/workout/${activeSession.id}`)}
            />
          </Card>
        ) : (
          <Button
            title="Start workout"
            className="h-14 w-full self-stretch"
            onPress={() => router.push(`/workout/${startSession()}`)}
          />
        )}

        {lastSession ? (
          <Card>
            <Label>Last session</Label>
            <Title className="mt-1">
              {lastSession.endedAt ? formatDateTime(lastSession.endedAt) : ""}
            </Title>
            <View className="mt-3 flex-row items-baseline gap-2">
              <Text className="text-3xl font-bold text-zinc-50 tabular-nums">
                {formatWeight(sessionVolume(lastSession, unit), unit)}
              </Text>
              <Label>volume</Label>
            </View>
            <Muted className="mt-1 tabular-nums">
              {lastSession.exercises.length} exercises
            </Muted>
          </Card>
        ) : (
          <Card>
            <Label>Ready</Label>
            <Muted className="mt-1">
              No sessions yet. Start your first workout.
            </Muted>
          </Card>
        )}

        <View>
          <Label>Presets</Label>
          {folders.length === 0 ? (
            <Muted className="mt-2">No folders yet.</Muted>
          ) : (
            <View className="mt-2">
              {folders.map((folder, i) => {
                const count = templateWorkouts.filter(
                  (w) => w.folderId === folder.id,
                ).length;
                return (
                  <Pressable
                    key={folder.id}
                    onPress={() => router.push(`/folder/${folder.id}`)}
                    className={`flex-row items-center justify-between py-3 ${
                      i > 0 ? "border-t border-zinc-800/60" : ""
                    } active:bg-zinc-900`}
                  >
                    <View className="flex-1">
                      <Text className="text-base font-bold text-zinc-50">
                        {folder.name}
                      </Text>
                      <Muted className="mt-0.5 tabular-nums">
                        {count} workouts
                      </Muted>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color="#3f3f46"
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
          <Button
            title="New folder"
            variant="secondary"
            className="mt-3 w-full self-stretch"
            onPress={handleNewFolder}
          />
        </View>
      </ScrollView>
    </View>
  );
}
