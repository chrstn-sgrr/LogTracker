import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { SetEntry, SetType, TemplateSet, Unit } from "@/types";
import { formatSetLoad, setHighlights, weightInUnit } from "@/domain";
import type { RepRange, SetHighlights, SetProgress } from "@/domain";
import { IconButton } from "@/components/ui";
import { SET_TYPE_OPTIONS, TypeSheet } from "@/components/exercise-sheets";
import { parseRepInput } from "@/components/exercise-targets";
import { RecordBadges } from "@/components/record-badges";
import type { RecordKind } from "@/progress";

export type SetFieldPatch = Partial<
  Pick<SetEntry, "weight" | "unit" | "reps" | "done" | "type" | "jointPain">
>;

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
  onChange,
}: {
  weight: number;
  unit: Unit;
  /** Routine editor: the unit is the Settings unit and cannot be toggled. */
  lockedUnit?: Unit;
  tone?: SetProgress | null;
  /** The number is an added load, shown as +0 lb rather than 0 lb. */
  bodyweight?: boolean;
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
        accessibilityLabel={`${bodyweight ? "Added weight" : "Weight"} in ${shownUnit}`}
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

/** A set being logged: weight, reps, joint pain flag, done and remove. */
export function LiveSetRow({
  set,
  index,
  number,
  prevSet,
  bodyweight = false,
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
  bodyweight?: boolean;
  /** The exercise's rep range, which sets the highlight for a planned weight jump. */
  range?: RepRange;
  /** Records this set beat. */
  records?: RecordKind[];
  onChange: (patch: SetFieldPatch) => void;
  onRemove: () => void;
}) {
  const highlights: SetHighlights = prevSet
    ? setHighlights(set, prevSet, bodyweight, range)
    : { weight: null, reps: null };
  return (
    <>
      <View className={`flex-row items-center gap-1 py-2 ${rowBorder(index)}`}>
        <SetTypeButton
          type={set.type ?? "working"}
          number={number}
          onChange={(type) => onChange({ type })}
        />
        <WeightField
          weight={set.weight}
          unit={set.unit}
          tone={highlights.weight}
          bodyweight={bodyweight}
          onChange={(weight, unit) => onChange({ weight, unit })}
        />
        <TextInput
          className={`h-12 min-w-0 flex-1 rounded-xl border px-2.5 text-base text-zinc-50 tabular-nums ${toneFace(highlights.reps)}`}
          value={set.reps > 0 ? String(set.reps) : ""}
          onChangeText={(text) => onChange({ reps: parseRepInput(text) })}
          placeholder={set.targetReps ?? "reps"}
          placeholderTextColor="#52525b"
          keyboardType="number-pad"
          inputMode="numeric"
          returnKeyType="done"
          accessibilityLabel="Reps"
        />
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
          onPress={() =>
            onChange({
              weight: prevSet.weight,
              unit: prevSet.unit,
              reps: prevSet.reps,
            })
          }
          className="mb-1 ml-9 flex-row items-baseline gap-1 active:opacity-60"
        >
          <Text className="text-xs text-zinc-500">Prev</Text>
          <Text className="text-xs font-semibold text-zinc-300 tabular-nums">
            {formatSetLoad(prevSet.weight, prevSet.unit, bodyweight)} × {prevSet.reps}
          </Text>
        </Pressable>
      )}
    </>
  );
}

/** A routine-day set: a planned weight and type, no reps or done. */
export function RoutineSetRow({
  set,
  index,
  number,
  unit,
  bodyweight = false,
  onChange,
  onRemove,
}: {
  set: TemplateSet;
  index: number;
  number: number | null;
  /** The Settings unit the routine editor is locked to. */
  unit: Unit;
  bodyweight?: boolean;
  onChange: (patch: Partial<Pick<TemplateSet, "weight" | "unit" | "type">>) => void;
  onRemove: () => void;
}) {
  return (
    <View className={`flex-row items-center gap-1 py-2 ${rowBorder(index)}`}>
      <SetTypeButton
        type={set.type ?? "working"}
        number={number}
        onChange={(type) => onChange({ type })}
      />
      <WeightField
        weight={set.weight}
        unit={set.unit}
        lockedUnit={unit}
        bodyweight={bodyweight}
        onChange={(weight, nextUnit) => onChange({ weight, unit: nextUnit })}
      />
      <IconButton icon="close" size="sm" dim label="Remove set" onPress={onRemove} />
    </View>
  );
}

/** A saved set in a finished workout, read only. */
export function FinishedSetRow({
  set,
  index,
  number,
  bodyweight = false,
  records,
}: {
  set: SetEntry;
  index: number;
  number: number | null;
  bodyweight?: boolean;
  records?: RecordKind[];
}) {
  const type: SetType = set.type ?? "working";
  const badge = setTypeBadge(type);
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
        <Text className="text-base font-semibold tabular-nums text-zinc-100">
          {formatSetLoad(set.weight, set.unit, bodyweight)}
        </Text>
        <Text className="text-sm text-zinc-600">×</Text>
        <Text className="text-base font-semibold tabular-nums text-zinc-100">
          {set.reps > 0 ? set.reps : (set.targetReps ?? set.reps)}
        </Text>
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

/** A saved set being corrected: type, weight, reps and the done tick are editable, and it can be removed. */
export function EditableFinishedSetRow({
  set,
  index,
  number,
  records,
  bodyweight = false,
  onChange,
  onRemove,
}: {
  set: SetEntry;
  index: number;
  number: number | null;
  records?: RecordKind[];
  bodyweight?: boolean;
  onChange: (
    patch: Partial<Pick<SetEntry, "weight" | "unit" | "reps" | "type" | "done">>,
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
        <WeightField
          weight={set.weight}
          unit={set.unit}
          bodyweight={bodyweight}
          onChange={(weight, unit) => onChange({ weight, unit })}
        />
        <TextInput
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-inset px-2.5 text-base text-zinc-50 tabular-nums"
          value={set.reps > 0 ? String(set.reps) : ""}
          onChangeText={(text) => onChange({ reps: parseRepInput(text) })}
          placeholder={set.targetReps ?? "reps"}
          placeholderTextColor="#52525b"
          keyboardType="number-pad"
          inputMode="numeric"
          returnKeyType="done"
          accessibilityLabel="Reps"
        />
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
