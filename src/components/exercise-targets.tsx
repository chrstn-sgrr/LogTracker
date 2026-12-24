import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import {
  DEFAULT_REST_SECONDS,
  REST_OPTIONS,
  formatRestDuration,
  formatTargets,
} from "@/domain";
import { Chip, Label, Sheet } from "@/components/ui";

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

function RepInput({
  value,
  placeholder,
  label,
  onChange,
}: {
  value: number;
  placeholder: string;
  label: string;
  onChange: (reps: number) => void;
}) {
  return (
    <TextInput
      className="h-12 w-20 rounded-xl border border-line bg-inset px-2 text-center text-base text-zinc-50 tabular-nums"
      value={value > 0 ? String(value) : ""}
      onChangeText={(text) => onChange(parseRepInput(text))}
      placeholder={placeholder}
      placeholderTextColor="#52525b"
      keyboardType="number-pad"
      inputMode="numeric"
      accessibilityLabel={label}
    />
  );
}

/**
 * Rep range and rest folded into one line, such as "8–12 reps · 2:00 rest".
 * Tapping it opens the sheet that edits both.
 */
export function TargetsLine({
  min,
  max,
  seconds,
  timed = false,
  onChange,
}: {
  min: number;
  max: number;
  seconds: number | undefined;
  /** Timed and distance exercises have no rep range, so only rest is shown and edited. */
  timed?: boolean;
  onChange: (patch: {
    targetRepMin?: number;
    targetRepMax?: number;
    restSeconds?: number;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const rest = seconds && seconds > 0 ? seconds : DEFAULT_REST_SECONDS;
  const summary = timed ? `${formatRestDuration(rest)} rest` : formatTargets(min, max, rest);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${summary}. ${timed ? "Edit rest" : "Edit rep range and rest"}`}
        className="mt-3 min-h-11 flex-row items-center justify-between rounded-xl border border-line bg-inset px-3 active:bg-zinc-800"
      >
        <Text className="min-w-0 flex-1 text-sm font-semibold text-zinc-200 tabular-nums">
          {summary}
        </Text>
        <Ionicons name="create-outline" size={16} color="#71717a" />
      </Pressable>
      {open && (
        <Sheet title={timed ? "Rest" : "Rep range and rest"} onClose={() => setOpen(false)}>
          {!timed && <Label className="mt-3">Rep range</Label>}
          {!timed && <View className="mt-1.5 flex-row items-center gap-2">
            <RepInput
              value={min}
              placeholder="Min"
              label="Minimum reps"
              onChange={(targetRepMin) => onChange({ targetRepMin })}
            />
            <Text className="text-zinc-500">–</Text>
            <RepInput
              value={max}
              placeholder="Max"
              label="Maximum reps"
              onChange={(targetRepMax) => onChange({ targetRepMax })}
            />
          </View>}
          <Label className={timed ? "mt-3" : "mt-4"}>Rest</Label>
          <View className="mt-1.5 flex-row flex-wrap gap-2">
            {REST_OPTIONS.map((option) => (
              <Chip
                key={option}
                label={formatRestDuration(option)}
                selected={option === rest}
                onPress={() => onChange({ restSeconds: option })}
              />
            ))}
          </View>
        </Sheet>
      )}
    </>
  );
}
