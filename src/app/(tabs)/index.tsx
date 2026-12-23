import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Button,
  Card,
  EmptyState,
  Label,
  Muted,
  SectionLabel,
  Title,
} from "@/components/ui";
import { formatDateTime, formatWeight, sessionVolume } from "@/domain";
import { useAppStore } from "@/store";

export default function LogScreen() {
  // The tab has no header of its own, so the greeting clears the status bar.
  const insets = useSafeAreaInsets();
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const startSession = useAppStore((s) => s.startSession);
  const folders = useAppStore((s) => s.folders);
  const templateWorkouts = useAppStore((s) => s.templateWorkouts);

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const lastSession = sessions.find((s) => s.endedAt !== null);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView
        contentContainerClassName="gap-4 p-4"
        contentContainerStyle={{ paddingTop: 16 + insets.top }}
      >
        <View>
          <Title className="text-2xl">Welcome Back</Title>
        </View>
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
          <View className="gap-2">
            <Button
              title="Start Workout"
              className="h-14 w-full self-stretch"
              onPress={() => router.push(`/workout/${startSession()}`)}
            />
            <Button
              title="Create Routine"
              variant="secondary"
              className="h-12 w-full self-stretch"
              onPress={() => router.push("/routines")}
            />
          </View>
        )}

        {lastSession ? (
          <Card>
            <Label>Last session</Label>
            <Title className="mt-1 text-xl">
              {lastSession.endedAt ? formatDateTime(lastSession.endedAt) : ""}
            </Title>
            <View className="mt-3 flex-row items-baseline gap-2">
              <Text className="text-3xl font-bold text-zinc-50 tabular-nums">
                {formatWeight(sessionVolume(lastSession, unit), unit)}
              </Text>
              <Label>volume</Label>
            </View>
            <Muted className="mt-1 tabular-nums">
              {lastSession.exercises.length}{" "}
              {lastSession.exercises.length === 1 ? "exercise" : "exercises"}
            </Muted>
          </Card>
        ) : (
          <EmptyState
            icon="barbell-outline"
            message="No sessions yet. Start your first workout."
          />
        )}

        <View>
          <SectionLabel>Routines</SectionLabel>
          {folders.length === 0 ? (
            <Muted className="mt-2">No routines yet.</Muted>
          ) : (
            <View className="-mx-2 mt-2">
              {folders.map((folder, i) => {
                const count = templateWorkouts.filter(
                  (w) => w.folderId === folder.id,
                ).length;
                return (
                  <Pressable
                    key={folder.id}
                    onPress={() => router.push(`/folder/${folder.id}`)}
                    className={`flex-row items-center justify-between rounded-lg px-2 py-3 ${
                      i > 0 ? "border-t border-white/[0.06]" : ""
                    } active:bg-zinc-900`}
                  >
                    <View className="flex-1">
                      <Text className="text-base font-semibold text-zinc-50">
                        {folder.name}
                      </Text>
                      <Muted className="mt-0.5 tabular-nums">
                        {count} {count === 1 ? "day" : "days"}
                      </Muted>
                    </View>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color="#52525b"
                    />
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}
