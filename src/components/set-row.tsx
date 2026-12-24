import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { SetEntry, SetType, SetValuePatch, TemplateSet, Unit } from "@/types";
import {
  formatSetSummary,
  kindHighlights,
  setHighlights,
  weightInUnit,
} from "@/domain";
import { formatSeconds, parseMetres, parseSeconds } from "@/set-kinds";
import type { SetKind } from "@/set-kinds";
import type { RepRange, SetHighlights, SetProgress } from "@/domain";
import { IconButton } from "@/components/ui";
import { SET_TYPE_OPTIONS, TypeSheet } from "@/components/exercise-sheets";
import { parseRepInput } from "@/components/exercise-targets";
import { RecordBadges } from "@/components/record-badges";
import type { RecordKind } from "@/progress";

export type SetFieldPatch = SetValuePatch &
  Partial<Pick<SetEntry, "done" | "type" | "jointPain">>;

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

function setTypeBadge(type: SetType): string | null {
  switch (type) {
    case "warmup":
      return "W";
    case "dropset":
      return "D";
    case "amrap":
      return "A";
    case "failure":
      return "F";
    case "backoff":
      return "B";
    default:
      return null;
  }
}

function setTypeColor(type: SetType): string {
  switch (type) {
    case "warmup":
      return "text-sky-400";
    case "dropset":
      return "text-orange-400";
    case "amrap":
      return "text-teal-400";
    case "failure":
      return "text-red-400";
    case "backoff":
      return "text-pink-400";
    default:
      return "text-zinc-600";
  }
}

function setTypeBadgeBg(type: SetType): string {
  switch (type) {
    case "warmup":
      return "bg-sky-400/15";
    case "dropset":
      return "bg-orange-400/15";
    case "amrap":
      return "bg-teal-400/15";
    case "failure":
      return "bg-red-400/15";
    case "backoff":
      return "bg-pink-400/15";
    default:
      return "";
  }
}

function toneFace(tone: SetProgress | null): string {
  return tone === "yellow"
    ? "border-amber-400 bg-amber-400/20"
    : tone === "green"
      ? "border-green-400 bg-green-400/20"
      : tone === "purple"
        ? "border-violet-500 bg-violet-600/40"
        : "border-line bg-inset";
}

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
function WeightField({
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
  const shownWeight = unit === shownUnit ? weight : weightInUnit(weight, unit, shownUnit);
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
        <Text className="pr-2.5 text-sm font-semibold text-zinc-500">{shownUnit}</Text>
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
    if (parseSeconds(text) !== seconds) text = seconds > 0 ? formatSeconds(seconds) : "";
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
      className={`h-12 min-w-0 flex-[1.4] flex-row items-center rounded-xl border ${toneFace(tone)}`}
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

/** The value boxes of one set, by kind: weight and reps, assistance and reps, time, or distance and time. */
function KindFields({
  kind,
  set,
  highlights,
  lockedUnit,
  onChange,
}: {
  kind: SetKind;
  set: Pick<SetEntry, "weight" | "unit" | "reps" | "seconds" | "distanceM" | "assistance" | "targetReps">;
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
        weight={kind === "assisted_bodyweight" ? (set.assistance ?? 0) : set.weight}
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

function SetTypeButton({
  type,
  number,
  onChange,
}: {
  type: SetType;
  number: number | null;
  onChange: (type: SetType) => void;
}) {
  const [open, setOpen] = useState(false);
  const badge = setTypeBadge(type);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Set type: ${
          SET_TYPE_OPTIONS.find((o) => o.value === type)?.label ?? "Working set"
        }`}
        className={`h-12 w-8 items-center justify-center rounded-lg active:bg-zinc-800 ${setTypeBadgeBg(type)}`}
      >
        <Text
          className={`text-sm font-bold tabular-nums ${
            badge ? setTypeColor(type) : "text-zinc-600"
          }`}
        >
          {badge ?? number}
        </Text>
      </Pressable>
      {open && (
        <TypeSheet
          value={type}
          onSelect={(next) => {
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function rowBorder(index: number): string {
  return index > 0 ? "border-t border-zinc-800/60" : "";
}

/** What tapping "Prev" copies into the set: the values this kind logs. */
function prevPatch(prev: SetEntry, kind: SetKind): SetValuePatch {
  switch (kind) {
    case "assisted_bodyweight":
      return { assistance: prev.assistance ?? 0, unit: prev.unit, reps: prev.reps };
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
        <KindFields kind={kind} set={set} highlights={highlights} onChange={onChange} />
        <Pressable
          onPress={() => onChange({ jointPain: !set.jointPain })}
          accessibilityRole="button"
          accessibilityLabel={
            set.jointPain ? "Joint pain flagged" : "Flag joint pain"
          }
          accessibilityState={{ selected: Boolean(set.jointPain) }}
          className={`h-10 w-7 items-center justify-center rounded-lg border ${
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
        <IconButton icon="close" size="sm" dim label="Remove set" onPress={onRemove} />
      </View>
      {records && records.length > 0 && (
        <View className="mb-1 ml-9">
          <RecordBadges kinds={records} />
        </View>
      )}
      {prevSet && (
        <Pressable
          onPress={() => onChange(prevPatch(prevSet, kind))}
          className="mb-1 ml-9 flex-row items-baseline gap-1 active:opacity-60"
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
      Pick<TemplateSet, "weight" | "unit" | "type" | "seconds" | "distanceM" | "assistance">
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
          weight={kind === "assisted_bodyweight" ? (set.assistance ?? 0) : set.weight}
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
      <IconButton icon="close" size="sm" dim label="Remove set" onPress={onRemove} />
    </View>
  );
}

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
  const type: SetType = set.type ?? "working";
  const badge = setTypeBadge(type);
  const parts =
    kind === "weight_reps" || kind === "bodyweight_reps"
      ? [
          formatSetSummary({ ...set, reps: 0 }, kind).replace(/ × 0$/, ""),
          "×",
          String(set.reps > 0 ? set.reps : (set.targetReps ?? set.reps)),
        ]
      : [formatSetSummary(set, kind)];
  return (
    <View className={`flex-row items-center justify-between py-3 ${rowBorder(index)}`}>
      <View className="min-w-0 flex-1 flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <Text
          className={`w-8 text-sm font-bold tabular-nums ${
            badge ? setTypeColor(type) : "text-zinc-600"
          }`}
        >
          {badge ?? number}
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
  onChange: (patch: SetValuePatch & Partial<Pick<SetEntry, "type" | "done">>) => void;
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
        <IconButton icon="close" size="sm" dim label="Remove set" onPress={onRemove} />
      </View>
      {records && records.length > 0 && (
        <View className="ml-9 mt-1">
          <RecordBadges kinds={records} />
        </View>
      )}
    </View>
  );
}
