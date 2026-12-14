import { useMemo, useState } from "react";
import type { ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Exercise, SessionExercise, SetEntry, Unit } from "@/types";
import { formatWeight } from "@/domain";
import { IconButton, Label, Muted, Segmented, Title } from "@/components/ui";

export interface ExerciseMetaPatch {
  machineBrand?: string;
  notes?: string;
  targetRepMin?: number;
  targetRepMax?: number;
}

const UNITS: readonly Unit[] = ["lb", "kg"];

function weightOptions(unit: Unit): number[] {
  const step = unit === "kg" ? 2.5 : 5;
  return Array.from({ length: 101 }, (_, i) => i * step);
}

function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center p-4">
        <Pressable
          className="absolute inset-0 bg-black/70"
          onPress={onClose}
        />
        <View className="w-full max-w-sm rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold tracking-tight text-zinc-50">
              {title}
            </Text>
            <IconButton icon="close" size="sm" onPress={onClose} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

function OptionRow({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`flex-row items-center justify-between rounded-lg px-3 py-3 ${
        selected ? "bg-zinc-800" : "active:bg-zinc-800"
      }`}
    >
      <View className="flex-row items-baseline gap-2">
        <Text
          className={`text-base tabular-nums ${
            selected ? "font-bold text-zinc-50" : "text-zinc-300"
          }`}
        >
          {label}
        </Text>
        {hint && (
          <Text className="text-xs uppercase tracking-wide text-zinc-600">
            {hint}
          </Text>
        )}
      </View>
      {selected && <Ionicons name="checkmark" size={16} color="#a3e635" />}
    </Pressable>
  );
}

function WeightSheet({
  value,
  unit,
  onSelect,
  onClose,
}: {
  value: number;
  unit: Unit;
  onSelect: (weight: number, unit: Unit) => void;
  onClose: () => void;
}) {
  const [draftUnit, setDraftUnit] = useState(unit);
  const [text, setText] = useState(value > 0 ? String(value) : "");
  const options = useMemo(() => weightOptions(draftUnit), [draftUnit]);

  const selectText = () => {
    if (text.trim() === "") return;
    const parsed = Number(text);
    if (Number.isFinite(parsed) && parsed >= 0) {
      onSelect(parsed, draftUnit);
    }
  };

  return (
    <Sheet title={`Weight · ${draftUnit}`} onClose={onClose}>
      <Segmented options={UNITS} value={draftUnit} onChange={setDraftUnit} />

      <View className="mt-3 flex-row items-center gap-2">
        <TextInput
          className="h-11 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-base text-zinc-50 tabular-nums"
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
          className="h-11 items-center justify-center rounded-lg bg-accent px-4 active:bg-lime-300"
        >
          <Text className="text-sm font-bold text-zinc-950">Set</Text>
        </Pressable>
      </View>

      <ScrollView
        className="mt-3 max-h-64"
        keyboardShouldPersistTaps="handled"
      >
        <View className="gap-1">
          {options.map((option) => (
            <OptionRow
              key={option}
              label={String(option)}
              hint={draftUnit}
              selected={option === value && draftUnit === unit}
              onPress={() => onSelect(option, draftUnit)}
            />
          ))}
        </View>
      </ScrollView>
    </Sheet>
  );
}

function PickerField({
  placeholder,
  value,
  onPress,
}: {
  placeholder: string;
  value: string;
  onPress: () => void;
}) {
  const filled = value !== "";
  return (
    <Pressable
      onPress={onPress}
      className="h-11 flex-1 flex-row items-center rounded-lg border border-zinc-800 bg-zinc-950 active:bg-zinc-800"
    >
      <Text
        className={`flex-1 px-3 text-base tabular-nums ${
          filled ? "font-semibold text-zinc-50" : "text-zinc-500"
        }`}
        numberOfLines={1}
      >
        {filled ? value : placeholder}
      </Text>
      <Ionicons name="chevron-down" size={14} color="#52525b" style={{ marginRight: 10 }} />
    </Pressable>
  );
}

function SetRow({
  set,
  index,
  editable,
  hideDone = false,
  prevSet = null,
  onChange,
  onRemove,
}: {
  set: SetEntry;
  index: number;
  editable: boolean;
  hideDone?: boolean;
  prevSet?: SetEntry | null;
  onChange?: (
    patch: Partial<Pick<SetEntry, "weight" | "unit" | "reps" | "done">>,
  ) => void;
  onRemove?: () => void;
}) {
  // Template editor reuses this card with hideDone: weight only, no reps picker.
  const isTemplate = hideDone;
  const [picker, setPicker] = useState<"weight" | null>(null);

  const rowBorder = index > 0 ? "border-t border-zinc-800/60" : "";

  if (!editable) {
    return (
      <View className={`flex-row items-center justify-between py-3 ${rowBorder}`}>
        <View className="flex-row items-baseline gap-3">
          <Text className="w-7 text-sm font-bold tabular-nums text-zinc-600">
            {index + 1}
          </Text>
          <Text className="text-base font-semibold tabular-nums text-zinc-100">
            {formatWeight(set.weight, set.unit)}
          </Text>
          <Text className="text-sm text-zinc-600">×</Text>
          <Text className="text-base font-semibold tabular-nums text-zinc-100">
            {set.reps}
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
      <View className={`flex-row items-center gap-2 py-2 ${rowBorder}`}>
        <Text className="w-7 text-center text-sm font-bold tabular-nums text-zinc-600">
          {index + 1}
        </Text>
        {!isTemplate && (
          <Pressable
            onPress={() =>
              prevSet && onChange?.({ weight: prevSet.weight, unit: prevSet.unit })
            }
            className="w-16 items-center active:opacity-60"
          >
            <Text className="text-sm text-zinc-500 tabular-nums" numberOfLines={1}>
              {prevSet ? formatWeight(prevSet.weight, prevSet.unit) : "-"}
            </Text>
          </Pressable>
        )}
        <PickerField
          placeholder="weight"
          value={set.weight > 0 ? formatWeight(set.weight, set.unit) : ""}
          onPress={() => setPicker("weight")}
        />
        {!isTemplate && (
          <TextInput
            className="h-11 flex-1 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-base text-zinc-50 tabular-nums"
            value={set.reps > 0 ? String(set.reps) : ""}
            onChangeText={(text) => onChange?.({ reps: parseRepInput(text) })}
            placeholder="reps"
            placeholderTextColor="#52525b"
            keyboardType="number-pad"
            inputMode="numeric"
            returnKeyType="done"
          />
        )}
        {!isTemplate && (
          <IconButton
            icon="checkmark"
            size="md"
            active={set.done}
            onPress={() => onChange?.({ done: !set.done })}
          />
        )}
        <IconButton
          icon="close"
          size="sm"
          dim
          onPress={() => onRemove?.()}
        />
      </View>

      {picker === "weight" && (
        <WeightSheet
          value={set.weight}
          unit={set.unit}
          onSelect={(weight, unit) => {
            onChange?.({ weight, unit });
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
  onChangeSet?: (
    setId: string,
    patch: Partial<Pick<SetEntry, "weight" | "unit" | "reps" | "done">>,
  ) => void;
  onChangeMeta?: (patch: ExerciseMetaPatch) => void;
  onRemoveSet?: (setId: string) => void;
  onAddSet?: () => void;
  onRemoveExercise?: () => void;
}) {
  const isTemplate = hideDone;
  const brand = entry.machineBrand ?? "";
  const showBrand = Boolean(exercise?.isMachine) || brand.trim() !== "";
  const repMin = entry.targetRepMin ?? 0;
  const repMax = entry.targetRepMax ?? 0;
  const hasRange = repMin > 0 || repMax > 0;
  const rangeLabel =
    repMin > 0 && repMax > 0 ? `${repMin}-${repMax}` : repMin > 0 ? `${repMin}+` : `up to ${repMax}`;
  return (
    <View className="rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <View className="flex-row items-start justify-between">
        <View className="gap-0.5">
          {exercise && <Label>{exercise.muscleGroup}</Label>}
          <Title>{exercise?.name ?? "Unknown exercise"}</Title>
        </View>
        {editable && onRemoveExercise && (
          <Pressable
            onPress={onRemoveExercise}
            className="-mr-1 -mt-1 px-2 py-1 active:opacity-60"
          >
            <Text className="text-xs font-bold uppercase tracking-wide text-zinc-500">
              Remove
            </Text>
          </Pressable>
        )}
      </View>

      {editable && showBrand && onChangeMeta && (
        <View className="mt-3">
          <Label>Machine brand (optional)</Label>
          <TextInput
            className="mt-1.5 h-11 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-base text-zinc-50"
            value={brand}
            onChangeText={(text) => onChangeMeta({ machineBrand: text })}
            placeholder="e.g. Life Fitness"
            placeholderTextColor="#52525b"
            autoCapitalize="words"
          />
        </View>
      )}
      {!editable && brand.trim() !== "" && (
        <Muted className="mt-1">Brand: {brand.trim()}</Muted>
      )}

      {editable && isTemplate && onChangeMeta && (
        <View className="mt-3 flex-row items-center gap-2">
          <Label>Rep range</Label>
          <TextInput
            className="h-10 w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-center text-base text-zinc-50 tabular-nums"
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
            className="h-10 w-16 rounded-lg border border-zinc-800 bg-zinc-950 px-2 text-center text-base text-zinc-50 tabular-nums"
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
      {hasRange && (!editable || !isTemplate) && (
        <Muted className="mt-2">Target: {rangeLabel} reps</Muted>
      )}

      {!editable && prevPerformance && (
        <View className="mt-3 rounded-lg bg-zinc-950 p-3">
          <Label>Last time</Label>
          <Text className="mt-1.5 text-sm font-semibold text-zinc-400 tabular-nums">
            {prevPerformance.sets
              .map((s) => `${formatWeight(s.weight, s.unit)} × ${s.reps}`)
              .join("   ")}
          </Text>
        </View>
      )}

      <View className="mt-3">
        {editable && (
          <View className="flex-row items-center gap-2 pb-1">
            <Label className="w-7 text-center">Set</Label>
            {!isTemplate && <Label className="w-16 text-center">Prev</Label>}
            <Label className="flex-1">Weight</Label>
            {!isTemplate && <Label className="flex-1">Reps</Label>}
            {!isTemplate && <View className="w-11" />}
            <View className="w-9" />
          </View>
        )}
        {entry.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            index={i}
            editable={editable}
            hideDone={hideDone}
            prevSet={!isTemplate ? (prevPerformance?.sets[i] ?? null) : null}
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
        <View className="mt-3">
          <Label>Notes</Label>
          <TextInput
            className="mt-1.5 min-h-16 rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-base text-zinc-50"
            value={entry.notes ?? ""}
            onChangeText={(text) => onChangeMeta({ notes: text })}
            placeholder="Notes for this exercise"
            placeholderTextColor="#52525b"
            multiline
            textAlignVertical="top"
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
        <Pressable
          onPress={onAddSet}
          className="mt-3 flex-row items-center justify-center gap-2 rounded-lg border border-dashed border-zinc-700 py-3 active:bg-zinc-800"
        >
          <Ionicons name="add" size={16} color="#a3e635" />
          <Text className="text-sm font-bold text-accent">Add set</Text>
        </Pressable>
      )}

      {!editable && prevPerformance === null && (
        <Muted className="mt-2">First time logging this exercise.</Muted>
      )}
    </View>
  );
}
