import AsyncStorage from "@react-native-async-storage/async-storage";
import type { KeyValueStorage } from "./persistence";

/**
 * Device storage adapter. AsyncStorage uses native app storage on Android and
 * iOS and window.localStorage on web. Reads fall back to no saved state and
 * writes are best-effort so a storage failure does not break logging; the next
 * state change retries the full snapshot write.
 */
export const deviceStorage: KeyValueStorage = {
  async getItem(key) {
    try {
      return await AsyncStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async setItem(key, value) {
    try {
      await AsyncStorage.setItem(key, value);
    } catch {
      // In-memory state stays authoritative for this session.
    }
  },
  async removeItem(key) {
    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // Nothing to remove when device storage is unavailable.
    }
  },
};
