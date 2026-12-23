import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  REST_ADJUST_SECONDS,
  formatRestDuration,
  restRemainingSeconds,
} from "@/domain";
import { useAppStore } from "@/store";

/**
 * Rest countdown pinned above the bottom edge; the end time lives in the store.
 * It sits in the screen's flow under the scroll area, so it shrinks the
 * scrolling viewport instead of covering the last button or the scrollbar.
 */
export function RestBar({ endsAt }: { endsAt: number }) {
  const insets = useSafeAreaInsets();
  const adjustRest = useAppStore((s) => s.adjustRest);
  const clearRest = useAppStore((s) => s.clearRest);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  return (
    <View
      style={{ marginBottom: Math.max(insets.bottom, 12) }}
      className="mx-3 flex-row items-center gap-2 rounded-2xl border border-accent/40 bg-zinc-900 p-2 pl-4"
    >
      <View className="flex-1">
        <Text className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          Rest
        </Text>
        <Text
          className="text-3xl font-bold text-accent tabular-nums"
        >
          {formatRestDuration(restRemainingSeconds(endsAt, now))}
        </Text>
      </View>
      <BarButton
        label={`-${REST_ADJUST_SECONDS} s`}
        a11y={`Remove ${REST_ADJUST_SECONDS} seconds`}
        onPress={() => adjustRest(-REST_ADJUST_SECONDS)}
      />
      <BarButton
        label={`+${REST_ADJUST_SECONDS} s`}
        a11y={`Add ${REST_ADJUST_SECONDS} seconds`}
        onPress={() => adjustRest(REST_ADJUST_SECONDS)}
      />
      <BarButton label="Skip" a11y="Skip rest" onPress={clearRest} accent />
    </View>
  );
}

function BarButton({
  label,
  a11y,
  onPress,
  accent,
}: {
  label: string;
  a11y: string;
  onPress: () => void;
  accent?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      className={`min-h-11 min-w-14 items-center justify-center rounded-xl px-3 active:opacity-70 ${
        accent ? "bg-accent" : "bg-zinc-800"
      }`}
    >
      <Text
        className={`text-sm font-semibold ${
          accent ? "text-zinc-950" : "text-zinc-100"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}
