import { Text, View } from "react-native";
import type { Session, Unit } from "@/types";
import {
  formatElapsed,
  formatWeight,
  sessionSetCounts,
  sessionVolume,
} from "@/domain";
import { Button, Label, Muted, Sheet } from "@/components/ui";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View className="min-w-0 flex-1 rounded-xl border border-line bg-inset p-3">
      <Label>{label}</Label>
      <Text
        className="mt-1 text-xl font-bold text-zinc-50 tabular-nums"
        numberOfLines={1}
      >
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
  onSave,
  onClose,
}: {
  session: Session;
  unit: Unit;
  /** The moment Finish was pressed, so the shown duration matches the saved one. */
  now: number;
  onSave: () => void;
  onClose: () => void;
}) {
  const { done, total } = sessionSetCounts(session);
  return (
    <Sheet title="Workout summary" onClose={onClose}>
      <View className="mt-3 flex-row gap-2">
        <Stat label="Duration" value={formatElapsed(now - session.startedAt)} />
        <Stat label="Volume" value={formatWeight(sessionVolume(session, unit), unit)} />
        <Stat label="Sets" value={`${done}/${total}`} />
      </View>
      {done === 0 && (
        <Muted className="mt-3">No completed sets yet. You can still save it.</Muted>
      )}
      <View className="mt-4 gap-2">
        <Button title="Save workout" className="w-full self-stretch" onPress={onSave} />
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
