import { Text, View } from "react-native";
import type { SetProgress } from "@/domain";
import { toneFace } from "./set-rows/row-style";

// The set rows of a workout, routine day and finished workout, one file each under set-rows/.
export type { SetFieldPatch } from "./set-rows/set-row-types";
export { kindColumnLabels } from "./set-rows/kind-fields";
export { LiveSetRow } from "./set-rows/live-set-row";
export { RoutineSetRow } from "./set-rows/routine-set-row";
export {
  EditableFinishedSetRow,
  FinishedSetRow,
} from "./set-rows/finished-set-rows";

const COLOR_KEY: { tone: SetProgress; label: string }[] = [
  { tone: "yellow", label: "Matches or under" },
  { tone: "green", label: "1 rep ahead" },
  { tone: "purple", label: "2+ reps ahead" },
];

/** Explains the box colors, which compare each set with the same set last time. */
export function SetColorKey() {
  return (
    <View className="gap-2">
      {COLOR_KEY.map(({ tone, label }) => (
        <View key={tone} className="flex-row items-center gap-1.5">
          <View className={`h-3 w-3 rounded border ${toneFace(tone)}`} />
          <Text className="text-xs text-zinc-400">{label}</Text>
        </View>
      ))}
    </View>
  );
}
