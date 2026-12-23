import { randomUUID } from "expo-crypto";

/** RFC 4122 v4 UUID; Supabase uuid columns reject any other id format. */
export function uid(): string {
  return randomUUID();
}
