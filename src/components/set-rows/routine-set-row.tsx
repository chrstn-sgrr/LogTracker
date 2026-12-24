import { View } from "react-native";
import { IconButton } from "@/components/ui";
import type { SetKind } from "@/set-kinds";
import type { TemplateSet, Unit } from "@/types";
import { rowBorder } from "./row-style";
import { SetTypeButton } from "./set-type-button";
import { KindFields } from "./kind-fields";
import { WeightField } from "./weight-field";

/** A routine-day set: the planned value boxes and type, no reps or done. */
export function RoutineSetRow({
  set,
  index,
  number,
  unit,
  kind = "weight_reps",
  onChange,
  onRemove,
}: {
  set: TemplateSet;
  index: number;
  number: number | null;
  /** The Settings unit the routine editor is locked to. */
  unit: Unit;
  kind?: SetKind;
  onChange: (
    patch: Partial<
      Pick<
        TemplateSet,
        "weight" | "unit" | "type" | "seconds" | "distanceM" | "assistance"
      >
    >,
  ) => void;
  onRemove: () => void;
}) {
  return (
    <View className={`flex-row items-center gap-1 py-2 ${rowBorder(index)}`}>
      <SetTypeButton
        type={set.type ?? "working"}
        number={number}
        onChange={(type) => onChange({ type })}
      />
      {kind === "duration" || kind === "distance_duration" ? (
        <KindFields
          kind={kind}
          set={{ ...set, reps: 0 }}
          lockedUnit={unit}
          onChange={onChange}
        />
      ) : (
        <WeightField
          weight={
            kind === "assisted_bodyweight" ? (set.assistance ?? 0) : set.weight
          }
          unit={set.unit}
          lockedUnit={unit}
          bodyweight={kind === "bodyweight_reps"}
          noun={kind === "assisted_bodyweight" ? "Assistance" : undefined}
          onChange={(value, nextUnit) =>
            onChange(
              kind === "assisted_bodyweight"
                ? { assistance: value, unit: nextUnit }
                : { weight: value, unit: nextUnit },
            )
          }
        />
      )}
      <IconButton
        icon="close"
        size="sm"
        dim
        label="Remove set"
        onPress={onRemove}
      />
    </View>
  );
}
