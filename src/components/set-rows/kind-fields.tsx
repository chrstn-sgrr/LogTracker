import { useState } from "react";
import { Text, TextInput, View } from "react-native";
import type { SetHighlights, SetProgress } from "@/domain";
import { formatSeconds, parseMetres, parseSeconds } from "@/set-kinds";
import type { SetKind } from "@/set-kinds";
import { parseRepInput } from "@/components/exercise-targets";
import type { SetEntry, SetValuePatch, Unit } from "@/types";
import { toneFace } from "./row-style";
import { WeightField } from "./weight-field";

/** Column titles above a card's sets, in the order KindFields draws its boxes. */
export function kindColumnLabels(kind: SetKind): [string, string | null] {
  switch (kind) {
    case "bodyweight_reps":
      return ["Added", "Reps"];
    case "assisted_bodyweight":
      return ["Assist", "Reps"];
    case "duration":
      return ["Time", null];
    case "distance_duration":
      return ["Distance", "Time"];
    default:
      return ["Weight", "Reps"];
  }
}

/** Seconds typed as "90" or "1:30"; the draft keeps what was typed until the value changes from outside. */
function SecondsField({
  seconds,
  tone = null,
  flex,
  onChange,
}: {
  seconds: number;
  tone?: SetProgress | null;
  flex: string;
  onChange: (seconds: number) => void;
}) {
  const [draft, setDraft] = useState({
    text: seconds > 0 ? formatSeconds(seconds) : "",
    forSeconds: seconds,
  });
  let text = draft.text;
  if (draft.forSeconds !== seconds) {
    if (parseSeconds(text) !== seconds)
      text = seconds > 0 ? formatSeconds(seconds) : "";
    setDraft({ text, forSeconds: seconds });
  }
  return (
    <TextInput
      className={`h-12 min-w-0 ${flex} rounded-xl border px-2.5 text-base text-zinc-50 tabular-nums ${toneFace(tone)}`}
      value={text}
      onChangeText={(next) => {
        const cleaned = next.replace(/[^0-9:]/g, "");
        const parsed = parseSeconds(cleaned);
        setDraft({ text: cleaned, forSeconds: parsed ?? draft.forSeconds });
        if (parsed !== null) onChange(parsed);
      }}
      placeholder="0:00"
      placeholderTextColor="#52525b"
      keyboardType="numbers-and-punctuation"
      inputMode="text"
      returnKeyType="done"
      accessibilityLabel="Time, seconds or minutes and seconds"
    />
  );
}

/** Metres typed as a whole number, with the unit shown inside the box. */
function DistanceField({
  metres,
  tone = null,
  onChange,
}: {
  metres: number;
  tone?: SetProgress | null;
  onChange: (metres: number) => void;
}) {
  const [draft, setDraft] = useState({
    text: metres > 0 ? String(metres) : "",
    forMetres: metres,
  });
  let text = draft.text;
  if (draft.forMetres !== metres) {
    if (parseMetres(text) !== metres) text = metres > 0 ? String(metres) : "";
    setDraft({ text, forMetres: metres });
  }
  return (
    <View
      className={`h-12 min-w-0 flex-[1.7] flex-row items-center rounded-xl border ${toneFace(tone)}`}
    >
      <TextInput
        className="h-full min-w-0 flex-1 px-2.5 text-base font-semibold text-zinc-50 tabular-nums"
        value={text}
        onChangeText={(next) => {
          const cleaned = next.replace(/[^0-9]/g, "");
          const parsed = parseMetres(cleaned);
          setDraft({ text: cleaned, forMetres: parsed ?? draft.forMetres });
          if (parsed !== null) onChange(parsed);
        }}
        placeholder="0"
        placeholderTextColor="#52525b"
        keyboardType="number-pad"
        inputMode="numeric"
        returnKeyType="done"
        accessibilityLabel="Distance in metres"
      />
      <Text className="pr-2.5 text-sm font-semibold text-zinc-500">m</Text>
    </View>
  );
}

function RepsField({
  set,
  tone,
  onChange,
}: {
  set: Pick<SetEntry, "reps" | "targetReps">;
  tone: SetProgress | null;
  onChange: (patch: SetValuePatch) => void;
}) {
  return (
    <TextInput
      className={`h-12 min-w-0 flex-1 rounded-xl border px-2.5 text-base text-zinc-50 tabular-nums ${toneFace(tone)}`}
      value={set.reps > 0 ? String(set.reps) : ""}
      onChangeText={(text) => onChange({ reps: parseRepInput(text) })}
      placeholder={set.targetReps ?? "reps"}
      placeholderTextColor="#52525b"
      keyboardType="number-pad"
      inputMode="numeric"
      returnKeyType="done"
      accessibilityLabel="Reps"
    />
  );
}

/** The value boxes of one set, by kind: weight and reps, assistance and reps, time, or distance and time. */
export function KindFields({
  kind,
  set,
  highlights,
  lockedUnit,
  onChange,
}: {
  kind: SetKind;
  set: Pick<
    SetEntry,
    | "weight"
    | "unit"
    | "reps"
    | "seconds"
    | "distanceM"
    | "assistance"
    | "targetReps"
  >;
  highlights?: SetHighlights;
  lockedUnit?: Unit;
  onChange: (patch: SetValuePatch) => void;
}) {
  const first = highlights?.weight ?? null;
  const second = highlights?.reps ?? null;
  if (kind === "duration") {
    return (
      <SecondsField
        seconds={set.seconds ?? 0}
        tone={first}
        flex="flex-[2.4]"
        onChange={(seconds) => onChange({ seconds })}
      />
    );
  }
  if (kind === "distance_duration") {
    return (
      <>
        <DistanceField
          metres={set.distanceM ?? 0}
          tone={first}
          onChange={(distanceM) => onChange({ distanceM })}
        />
        <SecondsField
          seconds={set.seconds ?? 0}
          tone={second}
          flex="flex-1"
          onChange={(seconds) => onChange({ seconds })}
        />
      </>
    );
  }
  return (
    <>
      <WeightField
        weight={
          kind === "assisted_bodyweight" ? (set.assistance ?? 0) : set.weight
        }
        unit={set.unit}
        lockedUnit={lockedUnit}
        tone={first}
        bodyweight={kind === "bodyweight_reps"}
        noun={kind === "assisted_bodyweight" ? "Assistance" : undefined}
        onChange={(value, unit) =>
          onChange(
            kind === "assisted_bodyweight"
              ? { assistance: value, unit }
              : { weight: value, unit },
          )
        }
      />
      <RepsField set={set} tone={second} onChange={onChange} />
    </>
  );
}
