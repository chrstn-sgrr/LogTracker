import { useEffect } from "react";
import { AppState, Platform } from "react-native";
import { flushPendingSaves } from "./store";

/**
 * Saves are debounced, so a save can still be waiting when the app is
 * backgrounded or the tab is closed; the OS may kill the process right after.
 */
export function useFlushSavesOnBackground() {
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => {
      if (status !== "active") flushPendingSaves();
    });
    const onPageHide = () => flushPendingSaves();
    if (Platform.OS === "web") window.addEventListener("pagehide", onPageHide);
    return () => {
      subscription.remove();
      if (Platform.OS === "web") {
        window.removeEventListener("pagehide", onPageHide);
      }
    };
  }, []);
}
