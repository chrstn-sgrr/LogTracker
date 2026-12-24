import { toneFace } from "./row-style";
import { weightInUnit } from "@/domain";
import type { SetProgress } from "@/domain";
import type { Unit } from "@/types";
import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";

const UNIT_TOGGLE: Record<Unit, Unit> = { lb: "kg", kg: "lb" };

function parseWeightInput(text: string): number | null {
  const trimmed = text.trim().replace(",", ".");
  if (trimmed === "") return 0;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Weight typed in the row. The draft text stays as typed ("12." mid-entry)
 * and only follows the stored weight when it changes from outside, such as
 * Apply on a recommendation.
 */
export function WeightField({
  weight,
  unit,
  lockedUnit,
  tone = null,
  bodyweight = false,
  noun,
  onChange,
}: {
  weight: number;
  unit: Unit;
  /** Routine editor: the unit is the Settings unit and cannot be toggled. */
  lockedUnit?: Unit;
  tone?: SetProgress | null;
  /** The number is an added load, shown as +0 lb rather than 0 lb. */
  bodyweight?: boolean;
  /** Spoken name of the box when it is not the weight, e.g. "Assistance". */
  noun?: string;
  onChange: (weight: number, unit: Unit) => void;
}) {
  const shownUnit = lockedUnit ?? unit;
  // A weight saved in the other unit is converted, never shown under the wrong label or blank.
  const shownWeight =
    unit === shownUnit ? weight : weightInUnit(weight, unit, shownUnit);
  const [draft, setDraft] = useState({
    text: shownWeight > 0 ? String(shownWeight) : "",
    forWeight: shownWeight,
  });
  let text = draft.text;
  if (draft.forWeight !== shownWeight) {
    if (parseWeightInput(text) !== shownWeight) {
      text = shownWeight > 0 ? String(Math.round(shownWeight * 10) / 10) : "";
    }
    setDraft({ text, forWeight: shownWeight });
  }

  return (
    <View
      className={`h-12 min-w-0 flex-[1.4] flex-row items-center rounded-xl border ${toneFace(tone)}`}
    >
      {bodyweight && (
        <Text className="pl-2.5 text-base font-semibold text-zinc-500">+</Text>
      )}
      <TextInput
        className={`h-full min-w-0 flex-1 text-base font-semibold text-zinc-50 tabular-nums ${
          bodyweight ? "pl-0.5 pr-1" : "px-2.5"
        }`}
        value={text}
        onChangeText={(next) => {
          const cleaned = next.replace(/[^0-9.,]/g, "");
          const parsed = parseWeightInput(cleaned);
          setDraft({ text: cleaned, forWeight: parsed ?? draft.forWeight });
          if (parsed !== null) onChange(parsed, shownUnit);
        }}
        placeholder="0"
        placeholderTextColor="#52525b"
        keyboardType="decimal-pad"
        inputMode="decimal"
        returnKeyType="done"
        accessibilityLabel={`${noun ?? (bodyweight ? "Added weight" : "Weight")} in ${shownUnit}`}
      />
      {lockedUnit ? (
        <Text className="pr-2.5 text-sm font-semibold text-zinc-500">
          {shownUnit}
        </Text>
      ) : (
        <Pressable
          onPress={() => onChange(weight, UNIT_TOGGLE[unit])}
          accessibilityRole="button"
          accessibilityLabel={`Unit ${unit}, switch to ${UNIT_TOGGLE[unit]}`}
          hitSlop={6}
          className="h-full justify-center rounded-r-xl pl-1 pr-2.5 active:bg-white/10"
        >
          <Text className="text-sm font-semibold text-accent">{unit}</Text>
        </Pressable>
      )}
    </View>
  );
}
