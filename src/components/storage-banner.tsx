import { Text, View } from "react-native";
import { useWriteBlock } from "@/storage-status";

/** Shown while saving is off, so a change made now is not silently lost. */
export function StorageBanner() {
  const reason = useWriteBlock();
  if (reason === null) return null;
  return (
    <View
      accessibilityRole="alert"
      className="border-b border-amber-400/40 bg-amber-400/15 px-4 py-2"
    >
      <Text className="text-sm font-semibold text-amber-300">
        Changes are not saved
      </Text>
      <Text className="text-xs text-amber-200">
        {reason === "newer-version"
          ? "Your saved data comes from a newer version of LogTracker. Update the app to keep your changes."
          : "Your saved data could not be read, so LogTracker will not overwrite it. Restart the app, or import a backup in Settings."}
      </Text>
    </View>
  );
}
