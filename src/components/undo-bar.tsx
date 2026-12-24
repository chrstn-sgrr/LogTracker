import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";

const UNDO_WINDOW_MS = 6000;

/** A removed set's undo offer; it sits in the screen's flow so the rest bar stays visible. */
export function UndoBar({
  message,
  onUndo,
  onDismiss,
}: {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, UNDO_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [message, onDismiss]);
  return (
    <View className="flex-row items-center gap-3 border-t border-line bg-surface px-4 py-2">
      <Text className="min-w-0 flex-1 text-sm text-zinc-300" numberOfLines={1}>
        {message}
      </Text>
      <Pressable
        onPress={onUndo}
        accessibilityRole="button"
        accessibilityLabel="Undo remove set"
        className="min-h-11 justify-center rounded-xl px-3 active:opacity-70"
      >
        <Text className="text-sm font-semibold text-accent">Undo</Text>
      </Pressable>
    </View>
  );
}

/** What it takes to put a removed set back. */
export interface RemovedSet {
  sessionId: string;
  entryId: string;
  set: import("@/types").SetEntry;
  index: number;
}
