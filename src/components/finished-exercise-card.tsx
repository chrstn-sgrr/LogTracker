import { Text, TextInput, View } from "react-native";
import type { RecordKind } from "@/progress";
import type { Exercise, SessionExercise, SetEntry, SetValuePatch } from "@/types";
import { formatSetLoad, formatSetSummary, workingSetNumbers } from "@/domain";
import { isTimedKind, setKindOf } from "@/set-kinds";
import { ExerciseCardHeader } from "@/components/exercise-card-header";
import { rangeLabel } from "@/components/exercise-targets";
import { EditableFinishedSetRow, FinishedSetRow } from "@/components/set-row";
import { Button, Label, Muted } from "@/components/ui";

export type FinishedSetPatch = SetValuePatch &
  Partial<Pick<SetEntry, "type" | "done">>;

/**
 * One exercise of a finished workout with last time's sets for comparison;
 * read only until `editing`, which turns on set and notes fields.
 */
export function FinishedExerciseCard({
  entry,
  exercise,
  prevPerformance,
  recordBadges,
  editing = false,
  onChangeSet,
  onRemoveSet,
  onAddSet,
  onChangeNotes,
  swappedFrom,
}: {
  entry: SessionExercise;
  exercise: Exercise | undefined;
  prevPerformance: SessionExercise | null;
  recordBadges?: Map<string, RecordKind[]>;
  editing?: boolean;
  onChangeSet?: (setId: string, patch: FinishedSetPatch) => void;
  onRemoveSet?: (setId: string) => void;
  onAddSet?: () => void;
  onChangeNotes?: (notes: string) => void;
  /** Name of the planned exercise this one replaced for the day. */
  swappedFrom?: string;
}) {
  const kind = setKindOf(exercise);
  const bodyweight = kind === "bodyweight_reps";
  const setNumbers = workingSetNumbers(entry.sets);
  const brand = (entry.machineBrand ?? "").trim();
  const target = rangeLabel(entry.targetRepMin ?? 0, entry.targetRepMax ?? 0);
  return (
    <View className="rounded-2xl border border-line bg-surface p-4">
      <ExerciseCardHeader
        exercise={exercise}
        fallbackName={entry.exerciseName}
        swappedFrom={swappedFrom}
      />
      {brand !== "" && <Muted className="mt-1">Brand: {brand}</Muted>}
      {target && !isTimedKind(kind) && (
        <Muted className="mt-2">Target: {target} reps</Muted>
      )}

      {prevPerformance && (
        <View className="mt-3 rounded-xl border border-line bg-inset p-3">
          <Label>Last time</Label>
          <Text className="mt-1.5 text-sm font-semibold text-zinc-400 tabular-nums">
            {prevPerformance.sets
              .map((s) =>
                kind === "weight_reps" || kind === "bodyweight_reps"
                  ? `${formatSetLoad(s.weight, s.unit, bodyweight)} × ${
                      s.reps > 0 ? s.reps : (s.targetReps ?? s.reps)
                    }`
                  : formatSetSummary(s, kind),
              )
              .join("   ")}
          </Text>
        </View>
      )}

      <View className="mt-3">
        {entry.sets.map((set, i) =>
          editing ? (
            <EditableFinishedSetRow
              key={set.id}
              set={set}
              index={i}
              number={setNumbers[i]}
              records={recordBadges?.get(set.id)}
              kind={kind}
              onChange={(patch) => onChangeSet?.(set.id, patch)}
              onRemove={() => onRemoveSet?.(set.id)}
            />
          ) : (
            <FinishedSetRow
              key={set.id}
              set={set}
              index={i}
              number={setNumbers[i]}
              records={recordBadges?.get(set.id)}
              kind={kind}
            />
          ),
        )}
        {entry.sets.length === 0 && <Muted>No sets logged.</Muted>}
      </View>

      {editing && (
        <Button
          title="Add set"
          variant="secondary"
          className="mt-3 w-full self-stretch"
          onPress={() => onAddSet?.()}
        />
      )}

      {editing && (
        <View className="mt-3">
          <Label>Notes</Label>
          <TextInput
            className="mt-1.5 min-h-16 rounded-xl border border-line bg-inset px-3 py-2 text-base text-zinc-50"
            value={entry.notes ?? ""}
            onChangeText={(text) => onChangeNotes?.(text)}
            placeholder="Notes for this exercise"
            placeholderTextColor="#52525b"
            multiline
            textAlignVertical="top"
          />
        </View>
      )}
      {!editing && (entry.notes ?? "").trim() !== "" && (
        <View className="mt-3">
          <Label>Notes</Label>
          <Text className="mt-1 text-sm text-zinc-300">{entry.notes}</Text>
        </View>
      )}
      {prevPerformance === null && (
        <Muted className="mt-2">First time logging this exercise.</Muted>
      )}
    </View>
  );
}
