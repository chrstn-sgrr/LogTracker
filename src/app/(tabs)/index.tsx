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
import { STARTER_ROUTINES } from "@/starter-routines";
import {
  formatDateTime,
  formatDaysAgo,
  formatWholeWeight,
  lastDoneAt,
  latestFinishedSession,
  sessionVolume,
} from "@/domain";
import { backupReminderDue } from "@/export-reminder";
import { useExportStatus, useExportStatusReady } from "@/export-status";
import { formatDuration, nextRoutineDay, workoutsThisWeek } from "@/progress";
import { useAppStore } from "@/store";
import { useNowOnFocus } from "@/use-now";

export default function LogScreen() {
  // The tab has no header of its own, so the greeting clears the status bar.
  const insets = useSafeAreaInsets();
  const activeSessionId = useAppStore((s) => s.activeSessionId);
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const startSession = useAppStore((s) => s.startSession);
  const startSessionFromTemplate = useAppStore((s) => s.startSessionFromTemplate);
  const addStarterRoutine = useAppStore((s) => s.addStarterRoutine);
  const folders = useAppStore((s) => s.folders);
  const templateWorkouts = useAppStore((s) => s.templateWorkouts);

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  const lastSession = latestFinishedSession(sessions);
  const now = useNowOnFocus();
  const next = nextRoutineDay(sessions, folders, templateWorkouts);
  const nextDoneAt = next ? lastDoneAt(sessions, next.template.id) : null;
  const weekCount = workoutsThisWeek(sessions, now);
  const lastExportAt = useExportStatus((s) => s.lastExportAt);
  const exportStatusReady = useExportStatusReady();
  const remindBackup =
    exportStatusReady && backupReminderDue(sessions, lastExportAt, now);

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView
        contentContainerClassName="gap-4 p-4"
        contentContainerStyle={{ paddingTop: 16 + insets.top }}
      >
        <View>
          <Label>This week</Label>
          <Title className="mt-1 text-2xl">
            {weekCount} {weekCount === 1 ? "workout" : "workouts"}
          </Title>
        </View>
        {remindBackup && (
          <Pressable
            onPress={() => router.push("/settings")}
            accessibilityRole="button"
            accessibilityLabel="Back up your history in Settings"
          >
            <Card>
              <Label>Back up</Label>
              <Title className="mt-1 text-base">
                {lastExportAt === null
                  ? "You have not exported your history yet"
                  : "No export in over 14 days"}
              </Title>
              <Muted className="mt-1">
                Everything lives on this device. Export a copy in Settings.
              </Muted>
            </Card>
          </Pressable>
        )}
        {activeSession ? (
          <Card>
            <Label>In progress</Label>
            <Title className="mt-1">{activeSession.dayName ?? "Workout"}</Title>
            <Muted className="mt-1 tabular-nums">
              {formatDateTime(activeSession.startedAt)} ·{" "}
              {formatDuration(now - activeSession.startedAt)} elapsed
            </Muted>
            <Muted className="mt-0.5 tabular-nums">
              {activeSession.exercises.length}{" "}
              {activeSession.exercises.length === 1 ? "exercise" : "exercises"} logged
            </Muted>
            <Button
              title="Continue workout"
              className="mt-4 w-full self-stretch"
              onPress={() => router.push(`/workout/${activeSession.id}`)}
            />
          </Card>
        ) : (
          <View className="gap-2">
            {next && (
              <Card>
                <Label>Next up</Label>
                <Title className="mt-1 text-xl">{next.template.name}</Title>
                <Muted className="mt-1">
                  {next.folder.name}
                  {nextDoneAt !== null
                    ? ` · last done ${formatDaysAgo(nextDoneAt)}`
                    : ""}
                </Muted>
                <Button
                  title={`Start ${next.template.name}`}
                  className="mt-4 h-14 w-full self-stretch"
                  onPress={() =>
                    router.push(`/workout/${startSessionFromTemplate(next.template.id)}`)
                  }
                />
              </Card>
            )}
            <Button
              title="Start empty workout"
              variant={next ? "secondary" : "primary"}
              className={`${next ? "h-12" : "h-14"} w-full self-stretch`}
              onPress={() => router.push(`/workout/${startSession()}`)}
            />
            {!next && (
              <Button
                title="Create routine"
                variant="secondary"
                className="h-12 w-full self-stretch"
                onPress={() => router.push("/routines")}
              />
            )}
          </View>
        )}

        {lastSession ? (
          <Card>
            <Label>Last session</Label>
            <Title className="mt-1 text-xl">
              {lastSession.dayName ?? "Workout"}
            </Title>
            <Muted className="mt-0.5">
              {formatDateTime(lastSession.startedAt)}
            </Muted>
            <View className="mt-3 flex-row items-baseline gap-2">
              <Text className="text-3xl font-bold text-zinc-50 tabular-nums">
                {formatWholeWeight(sessionVolume(lastSession, unit), unit)}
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
          <View className="flex-row items-center justify-between">
            <SectionLabel>Routines</SectionLabel>
            {folders.length > 0 && (
              <Button
                title="New routine"
                size="sm"
                variant="ghost"
                onPress={() => router.push("/routines")}
              />
            )}
          </View>
          {folders.length === 0 ? (
            <View className="mt-2">
              <Muted>No routines yet. Add a starter, then change it to suit you.</Muted>
              <View className="mt-3 gap-2">
                {STARTER_ROUTINES.map((starter) => (
                  <Card key={starter.id}>
                    <View className="flex-row items-center justify-between gap-3">
                      <View className="min-w-0 flex-1">
                        <Text className="text-base font-semibold text-zinc-50">
                          {starter.name}
                        </Text>
                        <Muted className="mt-0.5">{starter.summary}</Muted>
                      </View>
                      <Button
                        title="Add"
                        accessibilityLabel={`Add ${starter.name} routine`}
                        size="sm"
                        variant="secondary"
                        onPress={() => addStarterRoutine(starter.id)}
                      />
                    </View>
                  </Card>
                ))}
              </View>
            </View>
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
