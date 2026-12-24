import AsyncStorage from "@react-native-async-storage/async-storage";
import KvStore from "expo-sqlite/kv-store";
import type { KeyValueStorage } from "./persistence";

/**
 * Phone storage: Expo's SQLite key-value store, which has none of Android
 * AsyncStorage's 2 MB read and 6 MB total limits. An entry not yet in SQLite
 * is copied once from AsyncStorage, where earlier app versions saved it; the
 * old copy stays untouched as a fallback. A read that fails throws, so the
 * caller keeps saving off rather than writing over data it could not read.
 */
export const deviceStorage: KeyValueStorage = {
  async getItem(key) {
    const current = await KvStore.getItem(key);
    if (current !== null) return current;
    const legacy = await AsyncStorage.getItem(key);
    if (legacy !== null) await KvStore.setItem(key, legacy);
    return legacy;
  },
  async setItem(key, value) {
    await KvStore.setItem(key, value);
  },
  async removeItem(key) {
    await KvStore.removeItem(key);
  },
};
