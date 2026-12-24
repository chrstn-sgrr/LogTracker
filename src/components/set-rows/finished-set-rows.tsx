import { Text, View } from "react-native";
import { formatSetSummary, setTypeStyle } from "@/domain";
import type { SetKind } from "@/set-kinds";
import { RecordBadges } from "@/components/record-badges";
import { IconButton } from "@/components/ui";
import type { RecordKind } from "@/progress";
import type { SetEntry, SetValuePatch } from "@/types";
import { rowBorder } from "./row-style";
import { SetTypeButton } from "./set-type-button";
import { KindFields } from "./kind-fields";

/** A saved set in a finished workout, read only. */
export function FinishedSetRow({
  set,
  index,
  number,
  kind = "weight_reps",
  records,
}: {
  set: SetEntry;
  index: number;
  number: number | null;
  kind?: SetKind;
  records?: RecordKind[];
}) {
  const type = set.type ?? "working";
  const style = setTypeStyle(type);
  const parts =
    kind === "weight_reps" || kind === "bodyweight_reps"
      ? [
          formatSetSummary({ ...set, reps: 0 }, kind).replace(/ × 0$/, ""),
          "×",
          String(set.reps > 0 ? set.reps : (set.targetReps ?? set.reps)),
        ]
      : [formatSetSummary(set, kind)];
  return (
    <View
      className={`flex-row items-center justify-between py-3 ${rowBorder(index)}`}
    >
      <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <Text
          className={`w-8 text-sm font-bold tabular-nums ${
            style.badge ? style.text : "text-zinc-600"
          }`}
        >
          {style.badge ?? number}
        </Text>
        {parts.map((part, i) => (
          <Text
            key={i}
            className={
              part === "×"
                ? "text-sm text-zinc-600"
                : "text-base font-semibold tabular-nums text-zinc-100"
            }
          >
            {part}
          </Text>
        ))}
        <RecordBadges kinds={records} />
      </View>
      <Text
        className={`text-[11px] font-bold uppercase tracking-[0.12em] ${
          set.done ? "text-accent" : "text-zinc-600"
        }`}
      >
        {set.done ? "Done" : "Skipped"}
      </Text>
    </View>
  );
}

/** A saved set being corrected: type, values and the done tick are editable, and it can be removed. */
export function EditableFinishedSetRow({
  set,
  index,
  number,
  records,
  kind = "weight_reps",
  onChange,
  onRemove,
}: {
  set: SetEntry;
  index: number;
  number: number | null;
  records?: RecordKind[];
  kind?: SetKind;
  onChange: (
    patch: SetValuePatch & Partial<Pick<SetEntry, "type" | "done">>,
  ) => void;
  onRemove: () => void;
}) {
  return (
    <View className={`py-2 ${rowBorder(index)}`}>
      <View className="flex-row items-center gap-1">
        <SetTypeButton
          type={set.type ?? "working"}
          number={number}
          onChange={(type) => onChange({ type })}
        />
        <KindFields kind={kind} set={set} onChange={onChange} />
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
        <View className="ml-9 mt-1">
          <RecordBadges kinds={records} />
        </View>
      )}
    </View>
  );
}
