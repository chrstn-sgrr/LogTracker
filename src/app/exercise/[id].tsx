import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import {
  Button,
  Card,
  Chip,
  ConfirmDialog,
  Label,
  LoadingState,
  Muted,
  NameDialog,
  SectionLabel,
  Title,
} from "@/components/ui";
import { TrendChart } from "@/components/trend-chart";
import {
  convertWeight,
  countSessionsUsing,
  formatDateTime,
  formatWeight,
  normalizeBrand,
} from "@/domain";
import {
  computeRecords,
  exerciseSessionRows,
  recordSummary,
  splitRowsByBrand,
} from "@/progress";
import { useAppStore, useStoreHydrated } from "@/store";
import { MUSCLE_GROUPS } from "@/types";

function MetaRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <View className="flex-row items-baseline gap-2">
      <Label className="w-28">{label}</Label>
      <Text className="flex-1 text-sm font-semibold text-zinc-100">{value}</Text>
    </View>
  );
}

function RecordStat({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-0 flex-1 rounded-xl border border-line bg-surface p-3">
      <Label>{label}</Label>
      <Text className="mt-1 text-base font-bold text-zinc-50 tabular-nums">
        {value}
      </Text>
    </View>
  );
}

function deleteMessage(name: string, used: number): string {
  if (used === 0) return `Delete “${name}”?`;
  const workouts = `${used} ${used === 1 ? "workout" : "workouts"}`;
  return `“${name}” is in ${workouts}. They keep showing its name, and routine days lose it. Delete it?`;
}

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const hydrated = useStoreHydrated();
  const exercise = useAppStore((s) => s.exercises.find((e) => e.id === id));
  const sessions = useAppStore((s) => s.sessions);
  const unit = useAppStore((s) => s.unit);
  const updateCustomExercise = useAppStore((s) => s.updateCustomExercise);
  const deleteCustomExercise = useAppStore((s) => s.deleteCustomExercise);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [brandKey, setBrandKey] = useState<string | null>(null);

  const rows = useMemo(
    () => exerciseSessionRows(id, sessions, unit),
    [id, sessions, unit],
  );
  const brandGroups = useMemo(() => splitRowsByBrand(rows), [rows]);
  const records = useMemo(
    () => recordSummary(computeRecords(sessions).get(id), unit),
    [id, sessions, unit],
  );
  const group =
    brandGroups.find((g) => normalizeBrand(g.brand) === brandKey) ??
    brandGroups[0];

  if (!hydrated) return <LoadingState />;
  if (!exercise) {
    return (
      <View className="flex-1 items-center justify-center bg-zinc-950">
        <Muted>Exercise not found.</Muted>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-zinc-950">
      <ScrollView contentContainerClassName="gap-4 p-4">
        <View>
          <Label>
            {exercise.muscleGroup}
            {exercise.isCustom ? " · custom" : ""}
            {exercise.isMachine ? " · machine" : ""}
          </Label>
          <Title className="mt-1">{exercise.name}</Title>
        </View>

        {!exercise.isCustom && (
        <Card>
          <View className="gap-2.5">
            <MetaRow label="Primary" value={exercise.primaryMuscle} />
            <MetaRow
              label="Secondary"
              value={exercise.secondaryMuscles?.join(", ")}
            />
            <MetaRow label="Equipment" value={exercise.equipment} />
            <MetaRow label="Muscle group" value={exercise.muscleGroup} />
          </View>
        </Card>
        )}

        {records && (
          <View className="flex-row gap-2">
            <RecordStat label="Heaviest" value={formatWeight(records.heaviest, unit)} />
            <RecordStat
              label="Est. 1RM"
              value={formatWeight(records.bestOneRepMax, unit)}
            />
            {records.mostReps && (
              <RecordStat
                label="Most reps"
                value={`${records.mostReps.reps} × ${formatWeight(
                  records.mostReps.weight,
                  unit,
                )}`}
              />
            )}
          </View>
        )}

        {group ? (
          <View className="gap-3">
            {brandGroups.length > 1 && (
              <View className="flex-row flex-wrap gap-2">
                {brandGroups.map((g) => (
                  <Chip
                    key={normalizeBrand(g.brand)}
                    label={g.brand || "No brand"}
                    selected={g === group}
                    onPress={() => setBrandKey(normalizeBrand(g.brand))}
                  />
                ))}
              </View>
            )}
            {group.rows.length > 1 && (
              <Card>
                <Label>Estimated 1RM over time</Label>
                <View className="mt-2">
                  <TrendChart
                    values={group.rows.map((r) => r.oneRepMax).reverse()}
                    height={96}
                  />
                </View>
              </Card>
            )}
            <SectionLabel>Past sessions</SectionLabel>
            <View>
              {group.rows.map((row, i) => (
                <Pressable
                  key={`${row.sessionId}-${i}`}
                  onPress={() => router.push(`/session/${row.sessionId}`)}
                  className={`rounded-lg px-1 py-3 active:bg-zinc-900 ${
                    i > 0 ? "border-t border-white/[0.06]" : ""
                  }`}
                >
                  <View className="flex-row items-baseline justify-between">
                    <Text className="text-sm font-semibold text-zinc-50">
                      {formatDateTime(row.at)}
                    </Text>
                    <Text className="text-xs text-zinc-400 tabular-nums">
                      1RM ~{formatWeight(row.oneRepMax, unit)}
                    </Text>
                  </View>
                  <Text className="mt-1 text-sm text-zinc-300 tabular-nums">
                    {row.sets
                      .map(
                        (s) =>
                          `${formatWeight(convertWeight(s.weight, s.unit, unit), unit)} × ${s.reps}`,
                      )
                      .join("   ")}
                  </Text>
                  {row.bestSet && (
                    <Muted className="mt-1 tabular-nums">
                      Best set {formatWeight(row.bestSet.weight, row.bestSet.unit)} ×{" "}
                      {row.bestSet.reps}
                    </Muted>
                  )}
                </Pressable>
              ))}
            </View>
          </View>
        ) : (
          <Muted>No finished sessions with this exercise yet.</Muted>
        )}

        {exercise.isCustom && (
          <Card className="gap-4">
            <View>
              <Label>Muscle group</Label>
              <View className="mt-2 flex-row flex-wrap gap-2">
                {MUSCLE_GROUPS.map((group) => (
                  <Chip
                    key={group}
                    label={group}
                    selected={group === exercise.muscleGroup}
                    onPress={() =>
                      updateCustomExercise(exercise.id, { muscleGroup: group })
                    }
                  />
                ))}
              </View>
            </View>
            <View className="flex-row gap-2">
              <Button
                title="Rename"
                variant="secondary"
                className="flex-1 self-stretch"
                onPress={() => setRenameOpen(true)}
              />
              <Button
                title="Delete"
                variant="destructive"
                className="flex-1 self-stretch"
                onPress={() => setDeleteOpen(true)}
              />
            </View>
          </Card>
        )}
      </ScrollView>

      <NameDialog
        visible={renameOpen}
        title="Rename exercise"
        initialValue={exercise.name}
        onCancel={() => setRenameOpen(false)}
        onConfirm={(name) => {
          updateCustomExercise(exercise.id, { name });
          setRenameOpen(false);
        }}
      />
      <ConfirmDialog
        visible={deleteOpen}
        title="Delete exercise"
        message={deleteMessage(exercise.name, countSessionsUsing(sessions, exercise.id))}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => {
          setDeleteOpen(false);
          deleteCustomExercise(exercise.id);
          router.back();
        }}
      />
    </View>
  );
}
