import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Exercise, SetType, TemplateExercise, TemplateSet, Unit } from "@/types";
import { workingSetNumbers } from "@/domain";
import { isTimedKind, setKindOf } from "@/set-kinds";
import { ExerciseCardHeader } from "@/components/exercise-card-header";
import { RepRangeRow, RestRow } from "@/components/exercise-targets";
import { RoutineSetRow, kindColumnLabels } from "@/components/set-row";
import { Label, Muted, Segmented } from "@/components/ui";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

export interface RoutineExercisePatch {
  machineBrand?: string;
  notes?: string;
  repMin?: number;
  repMax?: number;
  restSeconds?: number;
  autoWarmups?: boolean;
}

/** One exercise of a routine day: planned weights, rep range, rest and warmups. */
export function RoutineDayExerciseCard({
  entry,
  exercise,
  unit,
  onMoveUp,
  onMoveDown,
  onChangeSet,
  onChangeExercise,
  onRemoveSet,
  onAddSet,
  onRemoveExercise,
}: {
  entry: TemplateExercise;
  exercise: Exercise | undefined;
  unit: Unit;
  onMoveUp: (() => void) | null;
  onMoveDown: (() => void) | null;
  onChangeSet: (
    setId: string,
    patch: Partial<
      Pick<TemplateSet, "weight" | "unit" | "type" | "seconds" | "distanceM" | "assistance">
    >,
  ) => void;
  onChangeExercise: (patch: RoutineExercisePatch) => void;
  onRemoveSet: (setId: string) => void;
  onAddSet: (type?: SetType) => void;
  onRemoveExercise: () => void;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const kind = setKindOf(exercise);
  const timed = isTimedKind(kind);
  const [firstLabel, secondLabel] = kindColumnLabels(kind);
  // The exercise's own note wins over the one saved on this day, as it does when a workout starts.
  const note = useAppStore((s) => s.exerciseNotes.find((n) => n.id === entry.exerciseId)?.text);
  const noteText = note ?? entry.notes ?? "";
  const setNumbers = workingSetNumbers(entry.sets);
  return (
    <View className="rounded-2xl border border-line bg-surface p-4">
      <ExerciseCardHeader
        exercise={exercise}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
        onRemove={onRemoveExercise}
      />

      {!timed && (
        <RepRangeRow
          min={entry.repMin ?? 0}
          max={entry.repMax ?? 0}
          onChange={(patch) =>
            onChangeExercise({
              ...(patch.targetRepMin !== undefined ? { repMin: patch.targetRepMin } : {}),
              ...(patch.targetRepMax !== undefined ? { repMax: patch.targetRepMax } : {}),
            })
          }
        />
      )}
      <RestRow
        seconds={entry.restSeconds}
        onChange={(restSeconds) => onChangeExercise({ restSeconds })}
      />
      {!timed && (
      <View className="mt-3 flex-row items-center gap-2">
        <Label>Warmups</Label>
        <Segmented
          options={["Manual", "Auto"] as const}
          value={entry.autoWarmups ? "Auto" : "Manual"}
          onChange={(value) => onChangeExercise({ autoWarmups: value === "Auto" })}
          className="flex-1"
        />
      </View>
      )}

      <View className="mt-3">
        <View className="flex-row items-center gap-1.5 pb-1">
          <Label className="w-8 text-center">Set</Label>
          <Label className={kind === "duration" ? "flex-[2.4]" : "flex-[1.4]"}>
            {firstLabel}
          </Label>
          {kind === "distance_duration" && secondLabel && (
            <Label className="flex-1">{secondLabel}</Label>
          )}
          <View className="w-10" />
        </View>
        {entry.sets.map((set, i) => (
          <RoutineSetRow
            key={set.id}
            set={set}
            index={i}
            number={setNumbers[i]}
            unit={unit}
            kind={kind}
            onChange={(patch) => onChangeSet(set.id, patch)}
            onRemove={() => onRemoveSet(set.id)}
          />
        ))}
        {entry.sets.length === 0 && <Muted>No sets yet — add your first.</Muted>}
      </View>

      <View className="mt-3">
        <Label>Notes</Label>
        <TextInput
          className="mt-1.5 min-h-16 rounded-xl border border-line bg-inset px-3 py-2 text-base text-zinc-50"
          value={noteText}
          onChangeText={(text) => onChangeExercise({ notes: text })}
          placeholder="Notes for this exercise, kept in every routine and workout"
          placeholderTextColor="#52525b"
          multiline
          textAlignVertical="top"
        />
      </View>
      <View className="mt-3">
        <Label>Machine brand</Label>
        <TextInput
          className="mt-1.5 h-12 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50"
          value={entry.machineBrand ?? ""}
          onChangeText={(text) => onChangeExercise({ machineBrand: text })}
          placeholder="e.g. Life Fitness"
          placeholderTextColor="#52525b"
          autoCapitalize="words"
        />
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
          {!entry.autoWarmups && !timed && (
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
    </View>
  );
}
