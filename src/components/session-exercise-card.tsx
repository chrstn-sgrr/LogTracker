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

const REPS_OPTIONS = Array.from({ length: 30 }, (_, i) => i + 1);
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

function RepsSheet({
  value,
  onSelect,
  onClose,
}: {
  value: number;
  onSelect: (reps: number) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Reps" onClose={onClose}>
      <ScrollView className="mt-3 max-h-72">
        <View className="gap-1">
          {REPS_OPTIONS.map((reps) => (
            <OptionRow
              key={reps}
              label={String(reps)}
              selected={reps === value}
              onPress={() => onSelect(reps)}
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
  onChange,
  onRemove,
}: {
  set: SetEntry;
  index: number;
  editable: boolean;
  hideDone?: boolean;
  onChange?: (
    patch: Partial<Pick<SetEntry, "weight" | "unit" | "reps" | "done">>,
  ) => void;
  onRemove?: () => void;
}) {
  const [picker, setPicker] = useState<"weight" | "reps" | null>(null);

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
        <PickerField
          placeholder="weight"
          value={set.weight > 0 ? formatWeight(set.weight, set.unit) : ""}
          onPress={() => setPicker("weight")}
        />
        <PickerField
          placeholder="reps"
          value={set.reps > 0 ? String(set.reps) : ""}
          onPress={() => setPicker("reps")}
        />
        {!hideDone && (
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
      {picker === "reps" && (
        <RepsSheet
          value={set.reps}
          onSelect={(reps) => {
            onChange?.({ reps });
            setPicker(null);
          }}
          onClose={() => setPicker(null)}
        />
      )}
    </>
  );
}

export function SessionExerciseCard({
  entry,
  exercise,
  prevPerformance,
  editable = false,
  hideDone = false,
  onChangeSet,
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
  onRemoveSet?: (setId: string) => void;
  onAddSet?: () => void;
  onRemoveExercise?: () => void;
}) {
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

      {prevPerformance && (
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
        {entry.sets.map((set, i) => (
          <SetRow
            key={set.id}
            set={set}
            index={i}
            editable={editable}
            hideDone={hideDone}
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
