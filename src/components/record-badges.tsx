import { Text, View } from "react-native";
import { RECORD_LABELS } from "@/progress";
import type { RecordKind } from "@/progress";

/** Small "PR" chips for the records a set beat. */
export function RecordBadges({ kinds }: { kinds: RecordKind[] | undefined }) {
  if (!kinds || kinds.length === 0) return null;
  return (
    <View
      className="flex-row flex-wrap gap-1"
      accessibilityLabel={`Personal record: ${kinds
        .map((k) => RECORD_LABELS[k])
        .join(", ")}`}
    >
      {kinds.map((kind) => (
        <View key={kind} className="rounded-md bg-amber-400/15 px-1.5 py-0.5">
          <Text className="text-[10px] font-bold uppercase tracking-wide text-amber-300">
            PR {RECORD_LABELS[kind]}
          </Text>
        </View>
      ))}
    </View>
  );
}
