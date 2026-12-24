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
  Segmented,
  SectionLabel,
  Title,
} from "@/components/ui";
import { PosePicture } from "@/components/pose-picture";
import { ProgressChart } from "@/components/progress-chart";
import {
  convertWeight,
  countSessionsUsing,
  formatSetLoad,
  formatSetSummary,
  isBodyweightExercise,
  formatDateTime,
  formatWeight,
  formatWholeWeight,
  sentenceCase,
  normalizeBrand,
} from "@/domain";
import {
  KIND_METRIC_LABELS,
  formatKindMetric,
  kindMetricsFor,
  kindRecordStats,
  kindSeries,
  kindSessionRows,
} from "@/kind-progress";
import type { KindMetric } from "@/kind-progress";
import { setKindOf } from "@/set-kinds";
import {
  computeRecords,
  exerciseSessionRows,
  recordSummary,
  splitRowsByBrand,
} from "@/progress";
import { useAppStore, useStoreHydrated } from "@/store";
import {
  chartMetricsFor,
  chartSeries,
  METRIC_LABELS,
  repMaxes,
} from "@/training-stats";
import type { ChartMetric } from "@/training-stats";
import { MUSCLE_GROUPS } from "@/types";

function MetaRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <View className="flex-row items-baseline gap-2">
      <Label className="w-28">{label}</Label>
      <Text className="flex-1 text-sm font-semibold text-zinc-100">
        {sentenceCase(value)}
      </Text>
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

const KIND_LOGS: Record<string, string> = {
  bodyweight_reps: "Logs reps, plus any added weight",
  assisted_bodyweight: "Logs reps with assistance; less is progress",
  duration: "Logs time",
  distance_duration: "Logs distance and time",
};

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
  const [pickedMetric, setPickedMetric] = useState<ChartMetric | null>(null);
  const [pickedKindMetric, setPickedKindMetric] = useState<KindMetric | null>(null);

  const kind = setKindOf(exercise);
  // Assisted, timed and distance exercises have their own records and history.
  const weightBased = kind === "weight_reps" || kind === "bodyweight_reps";
  const bodyweight = isBodyweightExercise(exercise);
  const kindRows = useMemo(
    () => (weightBased ? [] : kindSessionRows(id, sessions, kind)),
    [id, sessions, kind, weightBased],
  );
  const kindMetrics = kindMetricsFor(kind);
  const kindMetric =
    pickedKindMetric && kindMetrics.includes(pickedKindMetric)
      ? pickedKindMetric
      : kindMetrics[0];
  const kindPoints = kindMetric ? kindSeries(kindRows, kindMetric, unit) : [];
  const kindStats = kindRecordStats(kind, kindRows, unit);
  const rows = useMemo(
    () => exerciseSessionRows(id, sessions, unit, bodyweight),
    [id, sessions, unit, bodyweight],
  );
  const brandGroups = useMemo(() => splitRowsByBrand(rows), [rows]);
  const records = useMemo(
    () =>
      recordSummary(
        computeRecords(sessions, bodyweight ? new Set([id]) : undefined).get(id),
        unit,
      ),
    [id, sessions, unit, bodyweight],
  );
  const group =
    brandGroups.find((g) => normalizeBrand(g.brand) === brandKey) ??
    brandGroups[0];

  const metrics = chartMetricsFor(bodyweight);
  const metric =
    pickedMetric && metrics.includes(pickedMetric) ? pickedMetric : metrics[0];
  const series = chartSeries(group?.rows ?? [], metric, unit);
  const formatMetric = (value: number) =>
    metric === "bestReps" || metric === "totalReps"
      ? `${Math.round(value)} reps`
      : formatWeight(metric === "volume" ? Math.round(value) : value, unit);
  const bests = useMemo(
    () => repMaxes(id, sessions, unit),
    [id, sessions, unit],
  );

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
        <View className="flex-row items-center gap-4">
          <PosePicture
            exerciseId={exercise.id}
            size={112}
            label={`Pose picture for ${exercise.name}`}
          />
          <View className="min-w-0 flex-1">
            <Label>
              {exercise.muscleGroup}
              {exercise.isCustom ? " · custom" : ""}
              {exercise.isMachine ? " · machine" : ""}
            </Label>
            <Title className="mt-1">{exercise.name}</Title>
            {kind !== "weight_reps" && (
              <Muted className="mt-1">{KIND_LOGS[kind]}</Muted>
            )}
          </View>
        </View>

        {!exercise.isCustom && (
        <Card>
          <View className="gap-2.5">
            <MetaRow label="Primary" value={exercise.primaryMuscle} />
            <MetaRow
              label="Secondary"
              value={exercise.secondaryMuscles?.map(sentenceCase).join(", ")}
            />
            <MetaRow label="Equipment" value={exercise.equipment} />
            <MetaRow label="Muscle group" value={exercise.muscleGroup} />
          </View>
        </Card>
        )}

        {kindStats.length > 0 && (
          <View className="flex-row gap-2">
            {kindStats.map((stat) => (
              <RecordStat key={stat.label} label={stat.label} value={stat.value} />
            ))}
          </View>
        )}

        {weightBased && records && (
          <View className="flex-row gap-2">
            {bodyweight ? (
              records.mostReps && (
                <RecordStat
                  label="Most reps"
                  value={`${records.mostReps.reps} × ${formatSetLoad(
                    records.mostReps.weight,
                    unit,
                    true,
                  )}`}
                />
              )
            ) : (
              <>
                <RecordStat label="Heaviest" value={formatWeight(records.heaviest, unit)} />
                {records.bestOneRepMax > 0 && (
                  <RecordStat
                    label="Est. 1RM"
                    value={formatWholeWeight(records.bestOneRepMax, unit)}
                  />
                )}
                {records.mostReps && (
                  <RecordStat
                    label="Most reps"
                    value={`${records.mostReps.reps} × ${formatWeight(
                      records.mostReps.weight,
                      unit,
                    )}`}
                  />
                )}
              </>
            )}
          </View>
        )}

        {weightBased && !bodyweight && bests.some((b) => b.weight !== null) && (
          <Card>
            <Label>Best weight for reps</Label>
            <View className="mt-2">
              {bests.map((best, i) => (
                <View
                  key={best.reps}
                  className={`flex-row items-baseline justify-between py-2 ${
                    i > 0 ? "border-t border-white/[0.06]" : ""
                  }`}
                >
                  <Text className="text-sm text-zinc-300">
                    {best.reps} {best.reps === 1 ? "rep" : "reps"}
                  </Text>
                  <Text className="text-sm font-semibold text-zinc-50 tabular-nums">
                    {best.weight === null ? "—" : formatWeight(best.weight, unit)}
                    {best.at !== null && (
                      <Text className="font-normal text-zinc-500">
                        {"  "}
                        {new Date(best.at).toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                          year: "numeric",
                        })}
                      </Text>
                    )}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        )}

        {!weightBased && kindRows.length > 0 ? (
          <View className="gap-3">
            {kindPoints.length > 1 && (
              <Card>
                <View className="flex-row flex-wrap gap-2">
                  {kindMetrics.map((m) => (
                    <Chip
                      key={m}
                      label={KIND_METRIC_LABELS[m]}
                      selected={m === kindMetric}
                      onPress={() => setPickedKindMetric(m)}
                    />
                  ))}
                </View>
                <View className="mt-3">
                  <ProgressChart
                    points={kindPoints}
                    format={(value) => formatKindMetric(kindMetric, value, unit)}
                  />
                </View>
              </Card>
            )}
            <SectionLabel>Past sessions</SectionLabel>
            <View>
              {kindRows.map((row, i) => (
                <Pressable
                  key={`${row.sessionId}-${i}`}
                  onPress={() => router.push(`/session/${row.sessionId}`)}
                  className={`rounded-lg px-1 py-3 active:bg-zinc-900 ${
                    i > 0 ? "border-t border-white/[0.06]" : ""
                  }`}
                >
                  <Text className="text-sm font-semibold text-zinc-50">
                    {formatDateTime(row.at)}
                  </Text>
                  <Text className="mt-1 text-sm text-zinc-300 tabular-nums">
                    {row.sets.map((s) => formatSetSummary(s, kind)).join("   ")}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : !weightBased ? (
          <Muted>No finished sessions with this exercise yet.</Muted>
        ) : group ? (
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
            {series.length > 1 && (
              <Card>
                <View className="flex-row flex-wrap gap-2">
                  {metrics.map((m) => (
                    <Chip
                      key={m}
                      label={METRIC_LABELS[m]}
                      selected={m === metric}
                      onPress={() => setPickedMetric(m)}
                    />
                  ))}
                </View>
                <View className="mt-3">
                  <ProgressChart points={series} format={formatMetric} />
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
                    {(bodyweight || row.oneRepMax > 0) && (
                      <Text className="text-xs text-zinc-400 tabular-nums">
                        {bodyweight
                          ? `Best ${row.bestReps} reps`
                          : `1RM ~${formatWholeWeight(row.oneRepMax, unit)}`}
                      </Text>
                    )}
                  </View>
                  <Text className="mt-1 text-sm text-zinc-300 tabular-nums">
                    {row.sets
                      .map(
                        (s) =>
                          `${formatSetLoad(convertWeight(s.weight, s.unit, unit), unit, bodyweight)} × ${s.reps}`,
                      )
                      .join("   ")}
                  </Text>
                  {row.bestSet && (
                    <Muted className="mt-1 tabular-nums">
                      Best set{" "}
                      {formatSetLoad(row.bestSet.weight, row.bestSet.unit, bodyweight)} ×{" "}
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
            <View>
              <Label>Logs</Label>
              <Segmented
                options={["Weight", "Bodyweight"] as const}
                value={exercise.exerciseType === "bodyweight_reps" ? "Bodyweight" : "Weight"}
                onChange={(value) =>
                  updateCustomExercise(exercise.id, {
                    exerciseType: value === "Bodyweight" ? "bodyweight_reps" : "weight_reps",
                  })
                }
                className="mt-2"
              />
              <Muted className="mt-2">
                Bodyweight sets log reps, plus any weight you add.
              </Muted>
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
