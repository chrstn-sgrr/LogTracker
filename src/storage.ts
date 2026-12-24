import AsyncStorage from "@react-native-async-storage/async-storage";
import type { KeyValueStorage } from "./persistence";

/**
 * Web storage adapter: AsyncStorage is window.localStorage there. Phones use
 * storage.native.ts. A read that fails throws, so the caller keeps saving off
 * rather than writing over data it could not read; a failed write is dropped
 * and the next state change retries.
 */
export const deviceStorage: KeyValueStorage = {
  getItem: (key) => AsyncStorage.getItem(key),
  async setItem(key, value) {
    await AsyncStorage.setItem(key, value);
  },
  async removeItem(key) {
    await AsyncStorage.removeItem(key);
  },
};
