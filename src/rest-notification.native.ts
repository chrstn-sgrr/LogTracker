import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// One fixed id: scheduling again replaces the old alert, and cancelling works
// after a reload that lost the in-memory handle.
const REST_NOTIFICATION_ID = "rest-timer";
const CHANNEL_ID = "rest-timer";

Notifications.setNotificationHandler({
  // The app alerts by vibration and sound while open; skip a duplicate banner.
  handleNotification: async () => ({
    shouldPlaySound: false,
    shouldSetBadge: false,
    shouldShowBanner: false,
    shouldShowList: false,
  }),
});

async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === "android") {
    // Android 13+ only shows the permission prompt once a channel exists.
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "Rest timer",
      importance: Notifications.AndroidImportance.HIGH,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function scheduleRestNotification(endsAt: number): Promise<void> {
  try {
    if (endsAt <= Date.now() || !(await ensurePermission())) return;
    await Notifications.scheduleNotificationAsync({
      identifier: REST_NOTIFICATION_ID,
      content: { title: "Rest over", body: "Time for your next set." },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: new Date(endsAt),
        channelId: CHANNEL_ID,
      },
    });
  } catch {
    // A refused or failed notification must not break logging.
  }
}

export async function cancelRestNotification(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REST_NOTIFICATION_ID);
  } catch {
    // Nothing scheduled.
  }
}
