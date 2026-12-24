import { Text, View } from "react-native";
import type { Exercise, Session, Unit } from "@/types";
import { RECORD_LABELS, sessionRecordList } from "@/progress";
import type { RecordKind } from "@/progress";
import {
  formatElapsed,
  formatSetLoad,
  formatWholeWeight,
  sessionSetCounts,
  sessionVolume,
} from "@/domain";
import { Button, Label, Muted, Sheet } from "@/components/ui";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-0 flex-1 rounded-xl border border-line bg-inset p-3">
      <Label>{label}</Label>
      <Text className="mt-1 text-xl font-bold text-zinc-50 tabular-nums">
        {value}
      </Text>
    </View>
  );
}

/** Totals for the workout about to be saved; Save is the only way to finish it. */
export function FinishSummarySheet({
  session,
  unit,
  now,
  exercises,
  recordBadges,
  onSave,
  onDiscard,
  onClose,
}: {
  session: Session;
  unit: Unit;
  exercises: Exercise[];
  /** Records the workout beat, by set id. */
  recordBadges: Map<string, RecordKind[]>;
  /** The moment Finish was pressed, so the shown duration matches the saved one. */
  now: number;
  onSave: () => void;
  /** Offered instead of Save when no set is done, since such a workout is not worth keeping. */
  onDiscard: () => void;
  onClose: () => void;
}) {
  const { done, total } = sessionSetCounts(session);
  const records = sessionRecordList(session, recordBadges);
  return (
    <Sheet title="Workout summary" onClose={onClose}>
      <View className="mt-3 gap-2">
        <View className="flex-row">
          <Stat label="Volume" value={formatWholeWeight(sessionVolume(session, unit), unit)} />
        </View>
        <View className="flex-row gap-2">
          <Stat label="Duration" value={formatElapsed(now - session.startedAt)} />
          <Stat label="Sets" value={`${done}/${total}`} />
        </View>
      </View>
      {records.length > 0 && (
        <View className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3">
          <Label>
            {records.length === 1 ? "1 personal record" : `${records.length} personal records`}
          </Label>
          {records.map(({ entry, set, kinds }) => (
            <View key={set.id} className="mt-2 flex-row items-baseline justify-between gap-3">
              <Text className="min-w-0 flex-1 text-sm font-semibold text-zinc-100" numberOfLines={1}>
                {exercises.find((e) => e.id === entry.exerciseId)?.name ??
                  entry.exerciseName ??
                  "Exercise"}
              </Text>
              <Text className="text-sm text-amber-300 tabular-nums">
                {formatSetLoad(set.weight, set.unit, false)} × {set.reps}
                {" · "}
                {kinds.map((k) => RECORD_LABELS[k]).join(", ")}
              </Text>
            </View>
          ))}
        </View>
      )}
      {done === 0 && (
        <Muted className="mt-3">
          No sets are marked done, so there is nothing to save. Discard the workout or keep logging.
        </Muted>
      )}
      <View className="mt-4 gap-2">
        {done === 0 ? (
          <Button
            title="Discard workout"
            variant="destructive"
            className="w-full self-stretch"
            onPress={onDiscard}
          />
        ) : (
          <Button title="Save workout" className="w-full self-stretch" onPress={onSave} />
        )}
        <Button
          title="Keep logging"
          variant="ghost"
          className="w-full self-stretch"
          onPress={onClose}
        />
      </View>
    </Sheet>
  );
}
