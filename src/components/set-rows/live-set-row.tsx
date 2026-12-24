import { Ionicons } from "@expo/vector-icons";
import { Pressable, Text, View } from "react-native";
import { kindHighlights, formatSetSummary, setHighlights } from "@/domain";
import type { RepRange, SetHighlights } from "@/domain";
import type { SetKind } from "@/set-kinds";
import { IconButton } from "@/components/ui";
import { RecordBadges } from "@/components/record-badges";
import type { RecordKind } from "@/progress";
import type { SetEntry, SetValuePatch } from "@/types";
import { rowBorder } from "./row-style";
import { SetTypeButton } from "./set-type-button";
import { KindFields } from "./kind-fields";
import type { SetFieldPatch } from "./set-row-types";

/** What tapping "Prev" copies into the set: the values this kind logs. */
function prevPatch(prev: SetEntry, kind: SetKind): SetValuePatch {
  switch (kind) {
    case "assisted_bodyweight":
      return {
        assistance: prev.assistance ?? 0,
        unit: prev.unit,
        reps: prev.reps,
      };
    case "duration":
      return { seconds: prev.seconds ?? 0 };
    case "distance_duration":
      return { distanceM: prev.distanceM ?? 0, seconds: prev.seconds ?? 0 };
    default:
      return { weight: prev.weight, unit: prev.unit, reps: prev.reps };
  }
}

/** A set being logged: its value boxes, joint pain flag, done and remove. */
export function LiveSetRow({
  set,
  index,
  number,
  prevSet,
  kind = "weight_reps",
  records,
  range,
  onChange,
  onRemove,
}: {
  set: SetEntry;
  index: number;
  /** 1-based position among non-warmup sets; null for warmups. */
  number: number | null;
  prevSet: SetEntry | null;
  kind?: SetKind;
  /** The exercise's rep range, which sets the highlight for a planned weight jump. */
  range?: RepRange;
  /** Records this set beat. */
  records?: RecordKind[];
  onChange: (patch: SetFieldPatch) => void;
  onRemove: () => void;
}) {
  const highlights: SetHighlights = prevSet
    ? kind === "weight_reps" || kind === "bodyweight_reps"
      ? setHighlights(set, prevSet, kind === "bodyweight_reps", range)
      : kindHighlights(set, prevSet, kind)
    : { weight: null, reps: null };
  return (
    <>
      <View className={`flex-row items-center gap-1 py-2 ${rowBorder(index)}`}>
        <SetTypeButton
          type={set.type ?? "working"}
          number={number}
          onChange={(type) => onChange({ type })}
        />
        <KindFields
          kind={kind}
          set={set}
          highlights={highlights}
          onChange={onChange}
        />
        <Pressable
          onPress={() => onChange({ jointPain: !set.jointPain })}
          accessibilityRole="button"
          accessibilityLabel={
            set.jointPain ? "Joint pain flagged" : "Flag joint pain"
          }
          accessibilityState={{ selected: Boolean(set.jointPain) }}
          hitSlop={{ left: 4, right: 4 }}
          className={`h-11 w-9 items-center justify-center rounded-lg border ${
            set.jointPain
              ? "border-red-500/50 bg-red-500/15"
              : "border-transparent"
          }`}
        >
          <Ionicons
            name={set.jointPain ? "warning" : "warning-outline"}
            size={16}
            color={set.jointPain ? "#f87171" : "#52525b"}
          />
        </Pressable>
        <IconButton
          icon="checkmark"
          size="sm"
          active={set.done}
          label={set.done ? "Mark set not done" : "Mark set done"}
          onPress={() => onChange({ done: !set.done })}
        />
        <IconButton
          icon="close"
          size="sm"
          dim
          label="Remove set"
          onPress={onRemove}
        />
      </View>
      {records && records.length > 0 && (
        <View className="mb-1 ml-9">
          <RecordBadges kinds={records} />
        </View>
      )}
      {prevSet && (
        <Pressable
          onPress={() => onChange(prevPatch(prevSet, kind))}
          className="mb-1 ml-9 min-h-11 flex-row items-center gap-1 active:opacity-60"
        >
          <Text className="text-xs text-zinc-500">Prev</Text>
          <Text className="text-xs font-semibold text-zinc-300 tabular-nums">
            {formatSetSummary(prevSet, kind)}
          </Text>
        </Pressable>
      )}
    </>
  );
}
