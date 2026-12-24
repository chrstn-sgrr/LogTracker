import { Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import type { Exercise } from "@/types";
import { Label, Title } from "@/components/ui";

/** Muscle group and name, with optional move up / move down and Remove. */
export function ExerciseCardHeader({
  exercise,
  fallbackName,
  onMoveUp,
  onMoveDown,
  onRemove,
  onSwap,
  swappedFrom,
}: {
  exercise: Exercise | undefined;
  /** Name saved on the entry, shown when a deleted custom exercise no longer resolves. */
  fallbackName?: string;
  /** Undefined hides the control; null shows it disabled at the end of the list. */
  onMoveUp?: (() => void) | null;
  onMoveDown?: (() => void) | null;
  onRemove?: () => void;
  /** Shows a Swap for today link under the name. */
  onSwap?: () => void;
  /** Name of the planned exercise this one replaced for today. */
  swappedFrom?: string;
}) {
  const arrow = (
    icon: "chevron-up" | "chevron-down",
    label: string,
    onPress: (() => void) | null | undefined,
  ) =>
    onPress === undefined ? null : (
      <Pressable
        onPress={onPress ?? undefined}
        disabled={onPress === null}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: onPress === null }}
        hitSlop={{ left: 4, right: 4 }}
        className="h-11 w-9 items-center justify-center rounded-full active:bg-zinc-800"
      >
        <Ionicons
          name={icon}
          size={18}
          color={onPress === null ? "#3f3f46" : "#a1a1aa"}
        />
      </Pressable>
    );
  return (
    <View className="flex-row items-start justify-between">
      <View className="min-w-0 flex-1 gap-0.5">
        {exercise && <Label>{exercise.muscleGroup}</Label>}
        <Title>{exercise?.name ?? fallbackName ?? "Unknown exercise"}</Title>
        {swappedFrom && (
          <Text className="text-xs text-amber-400">
            Swapped from {swappedFrom} · today only
          </Text>
        )}
        {onSwap && (
          <Pressable
            onPress={onSwap}
            accessibilityRole="button"
            accessibilityLabel="Swap exercise for today"
            className="mt-1 flex-row items-center gap-1 self-start py-1.5 active:opacity-60"
          >
            <Ionicons name="swap-horizontal" size={14} color="#a1a1aa" />
            <Text className="text-xs font-semibold text-zinc-400">Swap for today</Text>
          </Pressable>
        )}
      </View>
      <View className="-mr-2 -mt-3 flex-row items-center">
        {arrow("chevron-up", "Move exercise up", onMoveUp)}
        {arrow("chevron-down", "Move exercise down", onMoveDown)}
        {onRemove && (
          <Pressable
            onPress={onRemove}
            accessibilityRole="button"
            accessibilityLabel="Remove exercise"
            className="min-h-11 justify-center px-2 active:opacity-60"
          >
            <Text className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
              Remove
            </Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}
