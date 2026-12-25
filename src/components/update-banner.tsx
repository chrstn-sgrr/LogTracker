import { Pressable, Text, View } from "react-native";
import { useAppStore } from "@/store";
import {
  shouldOfferServiceWorkerReload,
  useServiceWorkerUpdate,
} from "@/sw-updates";

/**
 * Shown on web when a newer version is waiting and no workout is open.
 * Never swaps code while a workout is in progress.
 */
export function UpdateBanner() {
  const { hasWaitingWorker, reloadToUpdate } = useServiceWorkerUpdate();
  const hasOpenWorkout = useAppStore((s) =>
    s.activeSessionId !== null &&
    s.sessions.some((sess) => sess.id === s.activeSessionId && sess.endedAt === null),
  );

  if (
    !shouldOfferServiceWorkerReload({
      hasWaitingWorker,
      hasOpenWorkout,
    })
  ) {
    return null;
  }

  return (
    <View
      accessibilityRole="alert"
      className="flex-row items-center justify-between gap-3 border-b border-line bg-zinc-900 px-4 py-2"
    >
      <Text className="flex-1 text-xs text-zinc-200">
        A new version of LogTracker is ready.
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => reloadToUpdate(hasOpenWorkout)}
        className="rounded-lg bg-accent px-3 py-1.5"
      >
        <Text className="text-xs font-semibold text-zinc-950">Reload</Text>
      </Pressable>
    </View>
  );
}
