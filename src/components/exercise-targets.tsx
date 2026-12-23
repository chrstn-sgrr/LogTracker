import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { DEFAULT_REST_SECONDS, formatRestDuration } from "@/domain";
import { Label } from "@/components/ui";
import { RestSheet } from "@/components/exercise-sheets";

export interface ExerciseMetaPatch {
  machineBrand?: string;
  notes?: string;
  targetRepMin?: number;
  targetRepMax?: number;
  restSeconds?: number;
  autoWarmups?: boolean;
}

export function parseRepInput(text: string): number {
  const n = parseInt(text.replace(/\D/g, ""), 10);
  return Number.isFinite(n) ? n : 0;
}

export function RepRangeRow({
  min,
  max,
  onChange,
}: {
  min: number;
  max: number;
  onChange: (patch: { targetRepMin?: number; targetRepMax?: number }) => void;
}) {
  return (
    <View className="mt-3 flex-row items-center gap-2">
      <Label>Rep range</Label>
      <TextInput
        className="h-12 w-16 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
        value={min > 0 ? String(min) : ""}
        onChangeText={(text) => onChange({ targetRepMin: parseRepInput(text) })}
        placeholder="Min"
        placeholderTextColor="#52525b"
        keyboardType="number-pad"
        inputMode="numeric"
        accessibilityLabel="Minimum reps"
      />
      <Text className="text-zinc-500">-</Text>
      <TextInput
        className="h-12 w-16 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
        value={max > 0 ? String(max) : ""}
        onChangeText={(text) => onChange({ targetRepMax: parseRepInput(text) })}
        placeholder="Max"
        placeholderTextColor="#52525b"
        keyboardType="number-pad"
        inputMode="numeric"
        accessibilityLabel="Maximum reps"
      />
    </View>
  );
}

export function RestRow({
  seconds,
  onChange,
}: {
  seconds: number | undefined;
  onChange: (seconds: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const value = seconds && seconds > 0 ? seconds : DEFAULT_REST_SECONDS;
  return (
    <View className="mt-3 flex-row items-center gap-2">
      <Label>Rest</Label>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Rest ${formatRestDuration(value)}`}
        className="h-12 min-w-0 flex-1 flex-row items-center rounded-xl border border-line bg-inset active:bg-zinc-800"
      >
        <Text className="flex-1 px-2.5 text-base font-semibold text-zinc-50 tabular-nums">
          {formatRestDuration(value)}
        </Text>
        <Ionicons name="chevron-down" size={14} color="#52525b" style={{ marginRight: 8 }} />
      </Pressable>
      {open && (
        <RestSheet
          value={value}
          onSelect={(next) => {
            onChange(next);
            setOpen(false);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </View>
  );
}

export function rangeLabel(min: number, max: number): string | null {
  if (min <= 0 && max <= 0) return null;
  return min > 0 && max > 0 ? `${min}-${max}` : min > 0 ? `${min}+` : `up to ${max}`;
}
