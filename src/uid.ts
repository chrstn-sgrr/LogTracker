import { getRandomValues, randomUUID } from "expo-crypto";

/** Format 16 random bytes as an RFC 4122 v4 UUID (sets version and variant bits). */
export function uuidFromBytes(bytes: Uint8Array): string {
  const b = Uint8Array.from(bytes);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = Array.from(b, (n) => n.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * RFC 4122 v4 UUID; Supabase uuid columns reject any other id format. On web,
 * expo-crypto's randomUUID needs a secure context (https or localhost) and
 * throws over plain http, such as the Expo LAN URL, so fall back to its
 * getRandomValues, which works everywhere.
 */
export function uid(): string {
  try {
    return randomUUID();
  } catch {
    return uuidFromBytes(getRandomValues(new Uint8Array(16)));
  }
}
