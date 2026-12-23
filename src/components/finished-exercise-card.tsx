import { Text, View } from "react-native";
import type { Exercise, SessionExercise } from "@/types";
import { formatSetLoad, isBodyweightExercise, workingSetNumbers } from "@/domain";
import { ExerciseCardHeader } from "@/components/exercise-card-header";
import { rangeLabel } from "@/components/exercise-targets";
import { FinishedSetRow } from "@/components/set-row";
import { Label, Muted } from "@/components/ui";

/** One exercise of a finished workout, read only, with last time's sets for comparison. */
export function FinishedExerciseCard({
  entry,
  exercise,
  prevPerformance,
}: {
  entry: SessionExercise;
  exercise: Exercise | undefined;
  prevPerformance: SessionExercise | null;
}) {
  const bodyweight = isBodyweightExercise(exercise);
  const setNumbers = workingSetNumbers(entry.sets);
  const brand = (entry.machineBrand ?? "").trim();
  const target = rangeLabel(entry.targetRepMin ?? 0, entry.targetRepMax ?? 0);
  return (
    <View className="rounded-2xl border border-line bg-surface p-4">
      <ExerciseCardHeader exercise={exercise} fallbackName={entry.exerciseName} />
      {brand !== "" && <Muted className="mt-1">Brand: {brand}</Muted>}
      {target && <Muted className="mt-2">Target: {target} reps</Muted>}

      {prevPerformance && (
        <View className="mt-3 rounded-xl border border-line bg-inset p-3">
          <Label>Last time</Label>
          <Text className="mt-1.5 text-sm font-semibold text-zinc-400 tabular-nums">
            {prevPerformance.sets
              .map(
                (s) =>
                  `${formatSetLoad(s.weight, s.unit, bodyweight)} × ${
                    s.reps > 0 ? s.reps : (s.targetReps ?? s.reps)
                  }`,
              )
              .join("   ")}
          </Text>
        </View>
      )}

      <View className="mt-3">
        {entry.sets.map((set, i) => (
          <FinishedSetRow
            key={set.id}
            set={set}
            index={i}
            number={setNumbers[i]}
            bodyweight={bodyweight}
          />
        ))}
        {entry.sets.length === 0 && <Muted>No sets logged.</Muted>}
      </View>

      {(entry.notes ?? "").trim() !== "" && (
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
