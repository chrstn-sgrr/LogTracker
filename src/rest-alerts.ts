import { createAudioPlayer } from "expo-audio";
import type { AudioPlayer } from "expo-audio";
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

const REST_DONE_PATTERN_MS = [0, 250, 120, 250];

let player: AudioPlayer | null = null;

function webVibrate(pattern: number | number[]) {
  // Browsers without the Vibration API (Safari, desktop) simply lack the method.
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    navigator.vibrate(pattern);
  }
}

/** Light tap when a set is marked done. */
export function setDoneHaptic() {
  if (Platform.OS === "web") {
    webVibrate(15);
    return;
  }
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** Vibration and a short beep for rest reaching zero while the app is open. */
export function restDoneAlert() {
  if (Platform.OS === "web") {
    webVibrate(REST_DONE_PATTERN_MS);
  } else {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
      () => {},
    );
  }
  try {
    player ??= createAudioPlayer(require("../assets/sounds/rest-done.wav"));
    player.seekTo(0);
    player.play();
  } catch {
    // Sound is a nicety; browsers block it before the first tap on the page.
  }
}
