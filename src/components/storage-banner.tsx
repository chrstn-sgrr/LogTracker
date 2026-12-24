import { Text, View } from "react-native";
import { useNewerVersionBlocked } from "@/storage-status";

/** Shown while data from a newer app version keeps this build from saving. */
export function StorageBanner() {
  if (!useNewerVersionBlocked()) return null;
  return (
    <View
      accessibilityRole="alert"
      className="border-b border-amber-400/40 bg-amber-400/15 px-4 py-2"
    >
      <Text className="text-sm font-semibold text-amber-300">
        Changes are not saved
      </Text>
      <Text className="text-xs text-amber-200">
        Your saved data comes from a newer version of LogTracker. Update the
        app to keep your changes.
      </Text>
    </View>
  );
}
