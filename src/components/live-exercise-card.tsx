import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Exercise, SessionExercise, SetType } from "@/types";
import type { ExerciseRecommendation } from "@/domain";
import {
  canApplyRecommendation,
  hasLoggedSets,
  matchingPrevSet,
  workingSetNumbers,
} from "@/domain";
import { isTimedKind, setKindOf } from "@/set-kinds";
import { Button, ConfirmDialog, Label, Muted, Segmented } from "@/components/ui";
import { ExerciseCardHeader } from "@/components/exercise-card-header";
import {
  RepRangeRow,
  RestRow,
} from "@/components/exercise-targets";
import type { ExerciseMetaPatch } from "@/components/exercise-targets";
import { LiveSetRow, kindColumnLabels } from "@/components/set-row";
import type { SetFieldPatch } from "@/components/set-row";
import type { RecordKind } from "@/progress";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

/** One exercise in the open workout: advice line, targets, sets and a folded More section. */
export function LiveExerciseCard({
  entry,
  exercise,
  prevPerformance,
  recommendation,
  onApplyRecommendation,
  onMoveUp,
  onMoveDown,
  onChangeSet,
  onChangeMeta,
  onRemoveSet,
  onAddSet,
  onRemoveExercise,
  onSwap,
  swappedFrom,
  recordBadges,
}: {
  entry: SessionExercise;
  exercise: Exercise | undefined;
  prevPerformance: SessionExercise | null;
  recommendation: ExerciseRecommendation;
  onApplyRecommendation: () => void;
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onChangeSet: (setId: string, patch: SetFieldPatch) => void;
  onChangeMeta: (patch: ExerciseMetaPatch) => void;
  onRemoveSet: (setId: string) => void;
  onAddSet: (type?: SetType) => void;
  onRemoveExercise: () => void;
  /** Opens the picker to replace this exercise for today only. */
  onSwap: () => void;
  /** Name of the planned exercise this one replaced. */
  swappedFrom?: string;
  /** Records beaten by set id, for the badges under each row. */
  recordBadges?: Map<string, RecordKind[]>;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const [confirmSwapOpen, setConfirmSwapOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const kind = setKindOf(exercise);
  const timed = isTimedKind(kind);
  const [firstLabel, secondLabel] = kindColumnLabels(kind);
  const setNumbers = workingSetNumbers(entry.sets);
  const brand = entry.machineBrand ?? "";
  const notes = entry.notes ?? "";
  const hasNotes = notes.trim() !== "";
  const showMore = moreOpen || hasNotes;

  return (
    <View className="rounded-2xl border border-line bg-surface p-4">
      <ExerciseCardHeader
        exercise={exercise}
        fallbackName={entry.exerciseName}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        onRemove={() =>
          hasLoggedSets(entry) ? setConfirmRemoveOpen(true) : onRemoveExercise()
        }
        onSwap={() => (hasLoggedSets(entry) ? setConfirmSwapOpen(true) : onSwap())}
        swappedFrom={swappedFrom}
      />

      <View className="mt-2 flex-row items-center gap-2">
        <Text
          className="min-w-0 flex-1 text-xs text-zinc-400"
          numberOfLines={1}
          accessibilityLabel={`${recommendation.title}. ${recommendation.detail}`}
        >
          <Text className="font-semibold text-zinc-200">
            {recommendation.title}
          </Text>
          {" · "}
          {recommendation.detail}
        </Text>
        {canApplyRecommendation(
          recommendation,
          prevPerformance,
          kind === "bodyweight_reps",
          kind,
        ) && (
          <Button
            title="Apply"
            size="sm"
            variant="secondary"
            onPress={onApplyRecommendation}
          />
        )}
      </View>

      {!timed && (
        <RepRangeRow
          min={entry.targetRepMin ?? 0}
          max={entry.targetRepMax ?? 0}
          onChange={onChangeMeta}
        />
      )}
      <RestRow
        seconds={entry.restSeconds}
        onChange={(restSeconds) => onChangeMeta({ restSeconds })}
      />

      <View className="mt-3">
        <View className="flex-row items-center gap-1 pb-1">
          <Label className="w-8 text-center">Set</Label>
          <Label className={kind === "duration" ? "flex-[2.4]" : "flex-[1.4]"}>
            {firstLabel}
          </Label>
          {secondLabel && <Label className="flex-1">{secondLabel}</Label>}
          <View className="w-[7.5rem]" />
        </View>
        {entry.sets.map((set, i) => (
          <LiveSetRow
            key={set.id}
            set={set}
            index={i}
            number={setNumbers[i]}
            prevSet={matchingPrevSet(entry.sets, i, prevPerformance?.sets)}
            kind={kind}
            records={recordBadges?.get(set.id)}
            range={{ min: entry.targetRepMin ?? 0, max: entry.targetRepMax ?? 0 }}
            onChange={(patch) => onChangeSet(set.id, patch)}
            onRemove={() => onRemoveSet(set.id)}
          />
        ))}
        {entry.sets.length === 0 && <Muted>No sets yet — add your first.</Muted>}
      </View>

      <View className="mt-3 gap-2">
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => onAddSet("working")}
            accessibilityRole="button"
            className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 active:bg-zinc-800"
          >
            <Ionicons name="add" size={16} color={accentHex} />
            <Text className="text-sm font-semibold text-accent">Add set</Text>
          </Pressable>
          {!entry.autoWarmups && kind !== "duration" && kind !== "distance_duration" && (
            <Pressable
              onPress={() => onAddSet("warmup")}
              accessibilityRole="button"
              className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 active:bg-zinc-800"
            >
              <Ionicons name="add" size={16} color={accentHex} />
              <Text className="text-sm font-semibold text-accent">Add warmup</Text>
            </Pressable>
          )}
        </View>
        {entry.autoWarmups && (
          <Muted className="text-xs">
            Warmups auto-generate from your heaviest working set.
          </Muted>
        )}
      </View>

      <Pressable
        onPress={() => setMoreOpen((open) => !open)}
        accessibilityRole="button"
        accessibilityState={{ expanded: showMore }}
        accessibilityLabel="More"
        className="mt-3 flex-row items-center justify-between border-t border-line pt-3 active:opacity-70"
      >
        <Label>More</Label>
        <View className="flex-row items-center gap-2">
          {!showMore && brand.trim() !== "" && (
            <Text className="text-xs text-zinc-500">{brand.trim()}</Text>
          )}
          <Ionicons
            name={showMore ? "chevron-up" : "chevron-down"}
            size={14}
            color="#52525b"
          />
        </View>
      </Pressable>
      {showMore && (
        <View className="mt-3 gap-3">
          <View>
            <Label>Notes</Label>
            <TextInput
              className="mt-1.5 min-h-16 rounded-xl border border-line bg-inset px-3 py-2 text-base text-zinc-50"
              value={notes}
              onChangeText={(text) => onChangeMeta({ notes: text })}
              placeholder="Notes for this exercise, kept in every routine and workout"
              placeholderTextColor="#52525b"
              multiline
              textAlignVertical="top"
            />
          </View>
          <View>
            <Label>Machine brand</Label>
            <TextInput
              className="mt-1.5 h-12 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50"
              value={brand}
              onChangeText={(text) => onChangeMeta({ machineBrand: text })}
              placeholder="e.g. Life Fitness"
              placeholderTextColor="#52525b"
              autoCapitalize="words"
            />
          </View>
          {!timed && (
          <View className="flex-row items-center gap-2">
            <Label>Warmups</Label>
            <Segmented
              options={["Manual", "Auto"] as const}
              value={entry.autoWarmups ? "Auto" : "Manual"}
              onChange={(value) => onChangeMeta({ autoWarmups: value === "Auto" })}
              className="flex-1"
            />
          </View>
          )}
        </View>
      )}

      <ConfirmDialog
        visible={confirmSwapOpen}
        title="Swap exercise"
        message={`Swap ${exercise?.name ?? "this exercise"} for another today? Its logged sets are replaced, and the routine day keeps the plan.`}
        confirmLabel="Swap"
        onCancel={() => setConfirmSwapOpen(false)}
        onConfirm={() => {
          setConfirmSwapOpen(false);
          onSwap();
        }}
      />
      <ConfirmDialog
        visible={confirmRemoveOpen}
        title="Remove exercise"
        message={`Remove ${exercise?.name ?? "this exercise"} and its logged sets?`}
        confirmLabel="Remove"
        onCancel={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          onRemoveExercise();
        }}
      />
    </View>
  );
}
