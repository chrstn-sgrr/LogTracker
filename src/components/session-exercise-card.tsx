import { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type {
  Exercise,
  SessionExercise,
  SetEntry,
  SetType,
  Unit,
} from "@/types";
import type { SetHighlights, SetProgress } from "@/domain";
import {
  DEFAULT_REST_SECONDS,
  REST_OPTIONS,
  formatRestDuration,
  formatWeight,
  hasLoggedSets,
  matchingPrevSet,
  setHighlights,
  workingSetNumbers,
} from "@/domain";
import { ConfirmDialog, IconButton, Label, Muted, Segmented, Sheet, Title } from "@/components/ui";
import { useAppStore } from "@/store";
import { getAccentPreset } from "@/theme";

export interface ExerciseMetaPatch {
  machineBrand?: string;
  notes?: string;
  targetRepMin?: number;
  targetRepMax?: number;
  restSeconds?: number;
  autoWarmups?: boolean;
}

const UNITS: readonly Unit[] = ["lb", "kg"];

const SET_TYPE_OPTIONS: {
  value: SetType;
  label: string;
  description: string;
}[] = [
  { value: "working", label: "Working set", description: "Standard working set" },
  {
    value: "warmup",
    label: "Warmup",
    description: "Excluded from volume and progression",
  },
  {
    value: "dropset",
    label: "Drop set",
    description: "Lighter set right after a working set",
  },
  { value: "amrap", label: "AMRAP", description: "As many reps as possible" },
  { value: "failure", label: "Failure", description: "Taken to muscular failure" },
  {
    value: "backoff",
    label: "Back off set",
    description: "Lighter working set after the top set",
  },
];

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

function WeightSheet({
  value,
  unit,
  lockedUnit,
  onSelect,
  onClose,
}: {
  value: number;
  unit: Unit;
  /** Routine editor: picker is locked to the Settings unit, no toggle. */
  lockedUnit?: Unit;
  onSelect: (weight: number, unit: Unit) => void;
  onClose: () => void;
}) {
  const [draftUnit, setDraftUnit] = useState(unit);
  const pickerUnit = lockedUnit ?? draftUnit;
  // A stored weight in another unit is never relabelled as a picker value.
  const sameUnit = pickerUnit === unit;
  const [text, setText] = useState(value > 0 && sameUnit ? String(value) : "");

  const selectText = () => {
    if (text.trim() === "") return;
    const parsed = Number(text.trim().replace(",", "."));
    if (Number.isFinite(parsed) && parsed >= 0) {
      onSelect(parsed, pickerUnit);
    }
  };

  return (
    <Sheet title={`Weight · ${pickerUnit}`} onClose={onClose}>
      {!lockedUnit && (
        <Segmented options={UNITS} value={draftUnit} onChange={setDraftUnit} />
      )}

      <View className="mt-3 flex-row items-center gap-2">
        <TextInput
          className="h-12 min-w-0 flex-1 rounded-xl border border-line bg-inset px-2.5 text-base text-zinc-50 tabular-nums"
          value={text}
          onChangeText={setText}
          onSubmitEditing={selectText}
          keyboardType="decimal-pad"
          inputMode="decimal"
          placeholder="Any weight"
          placeholderTextColor="#52525b"
        />
        <Pressable
          onPress={selectText}
          className="h-12 items-center justify-center rounded-xl bg-accent px-5 active:opacity-80"
        >
          <Text className="text-sm font-bold text-zinc-950">Set</Text>
        </Pressable>
      </View>
    </Sheet>
  );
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

function PickerField({
  placeholder,
  value,
  onPress,
  chevron = true,
  tone = null,
}: {
  placeholder: string;
  value: string;
  onPress: () => void;
  chevron?: boolean;
  tone?: SetProgress | null;
}) {
  const filled = value !== "";
  const face = `${toneFace(tone)} ${
    tone ? "active:opacity-80" : "active:bg-zinc-800"
  }`;
  return (
    <Pressable
      onPress={onPress}
      className={`h-12 min-w-0 flex-1 flex-row items-center rounded-xl border ${face}`}
    >
      <Text
        className={`flex-1 px-2.5 text-base tabular-nums ${
          filled ? "font-semibold text-zinc-50" : "text-zinc-500"
        }`}
        numberOfLines={1}
      >
        {filled ? value : placeholder}
      </Text>
      {chevron && (
        <Ionicons name="chevron-down" size={14} color="#52525b" style={{ marginRight: 8 }} />
      )}
    </Pressable>
  );
}

function TypeSheet({
  value,
  onSelect,
  onClose,
}: {
  value: SetType;
  onSelect: (type: SetType) => void;
  onClose: () => void;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  return (
    <Sheet title="Set type" onClose={onClose}>
      <ScrollView
        className="mt-3 max-h-96"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-1">
          {SET_TYPE_OPTIONS.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => onSelect(option.value)}
                className={`flex-row items-center justify-between rounded-xl px-3 py-2.5 ${
                  selected ? "bg-white/[0.08]" : "active:bg-zinc-800"
                }`}
              >
                <View className="flex-1 pr-2">
                  <Text
                    className={`text-sm ${
                      selected
                        ? "font-bold text-zinc-50"
                        : "font-semibold text-zinc-200"
                    }`}
                  >
                    {option.label}
                  </Text>
                  <Text className="text-xs text-zinc-500">
                    {option.description}
                  </Text>
                </View>
                {selected && (
                  <Ionicons name="checkmark" size={16} color={accentHex} />
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </Sheet>
  );
}

function RestSheet({
  value,
  onSelect,
  onClose,
}: {
  value: number;
  onSelect: (seconds: number) => void;
  onClose: () => void;
}) {
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  return (
    <Sheet title="Rest timer" onClose={onClose}>
      <ScrollView
        className="mt-3 max-h-64"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="gap-1">
          {REST_OPTIONS.map((seconds) => (
            <Pressable
              key={seconds}
              onPress={() => onSelect(seconds)}
              className={`flex-row items-center justify-between rounded-xl px-3 py-3 ${
                seconds === value ? "bg-white/[0.08]" : "active:bg-zinc-800"
              }`}
            >
              <Text
                className={`text-base tabular-nums ${
                  seconds === value
                    ? "font-bold text-zinc-50"
                    : "text-zinc-300"
                }`}
              >
                {formatRestDuration(seconds)}
              </Text>
              {seconds === value && (
                <Ionicons name="checkmark" size={16} color={accentHex} />
              )}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

function SetRow({
  set,
  index,
  number,
  editable,
  hideDone = false,
  pickerUnit,
  prevSet = null,
  onChange,
  onRemove,
}: {
  set: SetEntry;
  index: number;
  /** 1-based position among non-warmup sets; null for warmups. */
  number: number | null;
  editable: boolean;
  hideDone?: boolean;
  pickerUnit?: Unit;
  prevSet?: SetEntry | null;
  onChange?: (
    patch: Partial<
      Pick<SetEntry, "weight" | "unit" | "reps" | "done" | "type" | "jointPain">
    >,
  ) => void;
  onRemove?: () => void;
}) {
  // Template editor reuses this card with hideDone: weight only, no reps picker.
  const isTemplate = hideDone;
  const [picker, setPicker] = useState<"weight" | "type" | null>(null);
  const setType: SetType = set.type ?? "working";
  const badge = setTypeBadge(setType);

  const rowBorder = index > 0 ? "border-t border-zinc-800/60" : "";
  const highlights: SetHighlights =
    !isTemplate && prevSet
      ? setHighlights(set, prevSet)
      : { weight: null, reps: null };

  if (!editable) {
    return (
      <View className={`flex-row items-center justify-between py-3 ${rowBorder}`}>
        <View className="flex-row items-baseline gap-3">
          <Text
            className={`w-8 text-sm font-bold tabular-nums ${
              badge ? setTypeColor(setType) : "text-zinc-600"
            }`}
          >
            {badge ?? number}
          </Text>
          <Text className="text-base font-semibold tabular-nums text-zinc-100">
            {formatWeight(set.weight, set.unit)}
          </Text>
          <Text className="text-sm text-zinc-600">×</Text>
          <Text className="text-base font-semibold tabular-nums text-zinc-100">
            {set.reps > 0 ? set.reps : (set.targetReps ?? set.reps)}
          </Text>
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

  return (
    <>
      <View className={`flex-row items-center gap-1 py-2 ${rowBorder}`}>
        <Pressable
          onPress={() => setPicker("type")}
          accessibilityRole="button"
          accessibilityLabel={`Set type: ${
            SET_TYPE_OPTIONS.find((o) => o.value === setType)?.label ??
            "Working set"
          }`}
          className={`h-12 w-8 items-center justify-center rounded-lg active:bg-zinc-800 ${setTypeBadgeBg(setType)}`}
        >
          <Text
            className={`text-sm font-bold tabular-nums ${
              badge ? setTypeColor(setType) : "text-zinc-600"
            }`}
          >
            {badge ?? number}
          </Text>
        </Pressable>
        <PickerField
          placeholder="weight"
          value={set.weight > 0 ? formatWeight(set.weight, set.unit) : ""}
          onPress={() => setPicker("weight")}
          chevron={false}
          tone={highlights.weight}
        />
        {!isTemplate && (
          <TextInput
            className={`h-12 min-w-0 flex-1 rounded-xl border px-2.5 text-base text-zinc-50 tabular-nums ${toneFace(highlights.reps)}`}
            value={set.reps > 0 ? String(set.reps) : ""}
            onChangeText={(text) => onChange?.({ reps: parseRepInput(text) })}
            placeholder={set.targetReps ?? "reps"}
            placeholderTextColor="#52525b"
            keyboardType="number-pad"
            inputMode="numeric"
            returnKeyType="done"
          />
        )}
        {!isTemplate && (
          <Pressable
            onPress={() => onChange?.({ jointPain: !set.jointPain })}
            accessibilityRole="button"
            accessibilityLabel={
              set.jointPain ? "Joint pain flagged" : "Flag joint pain"
            }
            accessibilityState={{ selected: Boolean(set.jointPain) }}
            className={`h-10 w-8 items-center justify-center rounded-lg border ${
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
        )}
        {!isTemplate && (
          <IconButton
            icon="checkmark"
            size="sm"
            active={set.done}
            label={set.done ? "Mark set not done" : "Mark set done"}
            onPress={() => onChange?.({ done: !set.done })}
          />
        )}
        <IconButton
          icon="close"
          size="sm"
          dim
          label="Remove set"
          onPress={() => onRemove?.()}
        />
      </View>
      {!isTemplate && prevSet && (
        <Pressable
          onPress={() =>
            onChange?.({
              weight: prevSet.weight,
              unit: prevSet.unit,
              reps: prevSet.reps,
            })
          }
          className="mb-1 ml-9 flex-row items-baseline gap-1 active:opacity-60"
        >
          <Text className="text-xs text-zinc-500">Prev</Text>
          <Text className="text-xs font-semibold text-zinc-300 tabular-nums">
            {formatWeight(prevSet.weight, prevSet.unit)} × {prevSet.reps}
          </Text>
        </Pressable>
      )}

      {picker === "weight" && (
        <WeightSheet
          value={set.weight}
          unit={set.unit}
          lockedUnit={isTemplate ? pickerUnit : undefined}
          onSelect={(weight, unit) => {
            onChange?.({ weight, unit });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {picker === "type" && (
        <TypeSheet
          value={setType}
          onSelect={(type) => {
            onChange?.({ type });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </>
  );
}

function parseRepInput(text: string): number {
  const n = parseInt(text.replace(/\D/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

export function SessionExerciseCard({
  entry,
  exercise,
  prevPerformance,
  editable = false,
  hideDone = false,
  pickerUnit,
  onChangeSet,
  onChangeMeta,
  onRemoveSet,
  onAddSet,
  onRemoveExercise,
}: {
  entry: SessionExercise;
  exercise: Exercise | undefined;
  prevPerformance: SessionExercise | null;
  editable?: boolean;
  hideDone?: boolean;
  /** Template mode only: lock the weight picker to this (Settings) unit. */
  pickerUnit?: Unit;
  onChangeSet?: (
    setId: string,
    patch: Partial<
      Pick<SetEntry, "weight" | "unit" | "reps" | "done" | "type" | "jointPain">
    >,
  ) => void;
  onChangeMeta?: (patch: ExerciseMetaPatch) => void;
  onRemoveSet?: (setId: string) => void;
  onAddSet?: (type?: SetType) => void;
  onRemoveExercise?: () => void;
}) {
  const isTemplate = hideDone;
  const accentHex = getAccentPreset(useAppStore((s) => s.accentId)).hex;
  const [restPickerOpen, setRestPickerOpen] = useState(false);
  const [confirmRemoveOpen, setConfirmRemoveOpen] = useState(false);
  const setNumbers = workingSetNumbers(entry.sets);
  const brand = entry.machineBrand ?? "";
  const restSeconds =
    entry.restSeconds && entry.restSeconds > 0
      ? entry.restSeconds
      : DEFAULT_REST_SECONDS;
  const repMin = entry.targetRepMin ?? 0;
  const repMax = entry.targetRepMax ?? 0;
  const hasRange = repMin > 0 || repMax > 0;
  const rangeLabel =
    repMin > 0 && repMax > 0 ? `${repMin}-${repMax}` : repMin > 0 ? `${repMin}+` : `up to ${repMax}`;
  return (
    <View className="rounded-2xl border border-line bg-surface p-4">
      <View className="flex-row items-start justify-between">
        <View className="gap-0.5">
          {exercise && <Label>{exercise.muscleGroup}</Label>}
          <Title>{exercise?.name ?? entry.exerciseName ?? "Unknown exercise"}</Title>
        </View>
        {editable && onRemoveExercise && (
          <Pressable
            onPress={() =>
              hasLoggedSets(entry) ? setConfirmRemoveOpen(true) : onRemoveExercise()
            }
            accessibilityRole="button"
            className="-mr-1 -mt-1 px-2 py-1 active:opacity-60"
          >
            <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Remove
            </Text>
          </Pressable>
        )}
      </View>

      {!editable && brand.trim() !== "" && (
        <Muted className="mt-1">Brand: {brand.trim()}</Muted>
      )}

      {editable && onChangeMeta && (
        <View className="mt-3 flex-row items-center gap-2">
          <Label>Rep range</Label>
          <TextInput
            className="h-12 w-16 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
            value={repMin > 0 ? String(repMin) : ""}
            onChangeText={(text) =>
              onChangeMeta({ targetRepMin: parseRepInput(text) })
            }
            placeholder="Min"
            placeholderTextColor="#52525b"
            keyboardType="number-pad"
            inputMode="numeric"
          />
          <Text className="text-zinc-500">-</Text>
          <TextInput
            className="h-12 w-16 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
            value={repMax > 0 ? String(repMax) : ""}
            onChangeText={(text) =>
              onChangeMeta({ targetRepMax: parseRepInput(text) })
            }
            placeholder="Max"
            placeholderTextColor="#52525b"
            keyboardType="number-pad"
            inputMode="numeric"
          />
        </View>
      )}
      {editable && onChangeMeta && (
        <View className="mt-3 flex-row items-center gap-2">
          <Label>Rest</Label>
          <PickerField
            placeholder="Rest"
            value={formatRestDuration(restSeconds)}
            onPress={() => setRestPickerOpen(true)}
          />
        </View>
      )}
      {editable && onChangeMeta && (
        <View className="mt-3 flex-row items-center gap-2">
          <Label>Warmups</Label>
          <Segmented
            options={["Manual", "Auto"] as const}
            value={entry.autoWarmups ? "Auto" : "Manual"}
            onChange={(value) => onChangeMeta({ autoWarmups: value === "Auto" })}
            className="flex-1"
          />
        </View>
      )}
      {hasRange && !editable && (
        <Muted className="mt-2">Target: {rangeLabel} reps</Muted>
      )}

      {!editable && prevPerformance && (
        <View className="mt-3 rounded-xl border border-line bg-inset p-3">
          <Label>Last time</Label>
          <Text className="mt-1.5 text-sm font-semibold text-zinc-400 tabular-nums">
            {prevPerformance.sets
              .map(
                (s) =>
                  `${formatWeight(s.weight, s.unit)} × ${
                    s.reps > 0 ? s.reps : (s.targetReps ?? s.reps)
                  }`,
              )
              .join("   ")}
          </Text>
        </View>
      )}

      <View className="mt-3">
        {editable && (
          <View className="flex-row items-center gap-1.5 pb-1">
            <Label className="w-8 text-center">Set</Label>
            <Label className="flex-1">Weight</Label>
            {!isTemplate && <Label className="flex-1">Reps</Label>}
            {!isTemplate && <View className="w-10" />}
            <View className="w-10" />
          </View>
        )}
        {entry.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            index={i}
            number={setNumbers[i]}
            editable={editable}
            hideDone={hideDone}
            pickerUnit={pickerUnit}
            prevSet={
              !isTemplate
                ? matchingPrevSet(entry.sets, i, prevPerformance?.sets)
                : null
            }
            onChange={editable ? (patch) => onChangeSet?.(set.id, patch) : undefined}
            onRemove={
              editable && onRemoveSet ? () => onRemoveSet(set.id) : undefined
            }
          />
        ))}
        {entry.sets.length === 0 && (
          <Muted>{editable ? "No sets yet — add your first." : "No sets logged."}</Muted>
        )}
      </View>

      {editable && onChangeMeta && (
        <View className="mt-3 border-t border-line pt-3">
          <Label>Notes</Label>
          <TextInput
            className="mt-1.5 min-h-16 rounded-xl border border-line bg-inset px-3 py-2 text-base text-zinc-50"
            value={entry.notes ?? ""}
            onChangeText={(text) => onChangeMeta({ notes: text })}
            placeholder="Notes for this exercise"
            placeholderTextColor="#52525b"
            multiline
            textAlignVertical="top"
          />
        </View>
      )}
      {editable && onChangeMeta && (
        <View className="mt-3">
          <Label>Machine brand</Label>
          <TextInput
            className="mt-1.5 h-12 rounded-xl border border-line bg-inset px-3 text-base text-zinc-50"
            value={brand}
            onChangeText={(text) => onChangeMeta({ machineBrand: text })}
            placeholder="e.g. Life Fitness"
            placeholderTextColor="#52525b"
            autoCapitalize="words"
          />
        </View>
      )}
      {!editable && (entry.notes ?? "").trim() !== "" && (
        <View className="mt-3">
          <Label>Notes</Label>
          <Text className="mt-1 text-sm text-zinc-300">{entry.notes}</Text>
        </View>
      )}

      {editable && onAddSet && (
        <View className="mt-3 gap-2">
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => onAddSet("working")}
              className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 active:bg-zinc-800"
            >
              <Ionicons name="add" size={16} color={accentHex} />
              <Text className="text-sm font-semibold text-accent">Add set</Text>
            </Pressable>
            {!entry.autoWarmups && (
              <Pressable
                onPress={() => onAddSet("warmup")}
                className="h-12 flex-1 flex-row items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-700 active:bg-zinc-800"
              >
                <Ionicons name="add" size={16} color={accentHex} />
                <Text className="text-sm font-semibold text-accent">
                  Add warmup
                </Text>
              </Pressable>
            )}
          </View>
          {entry.autoWarmups && (
            <Muted className="text-xs">
              Warmups auto-generate from your heaviest working set.
            </Muted>
          )}
        </View>
      )}

      {!editable && prevPerformance === null && (
        <Muted className="mt-2">First time logging this exercise.</Muted>
      )}

      <ConfirmDialog
        visible={confirmRemoveOpen}
        title="Remove exercise"
        message={`Remove ${exercise?.name ?? "this exercise"} and its logged sets?`}
        confirmLabel="Remove"
        onCancel={() => setConfirmRemoveOpen(false)}
        onConfirm={() => {
          setConfirmRemoveOpen(false);
          onRemoveExercise?.();
        }}
      />

      {restPickerOpen && (
        <RestSheet
          value={restSeconds}
          onSelect={(seconds) => {
            onChangeMeta?.({ restSeconds: seconds });
            setRestPickerOpen(false);
          }}
          onClose={() => setRestPickerOpen(false)}
        />
      )}
    </View>
  );
}
