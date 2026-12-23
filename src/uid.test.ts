import { describe, expect, it } from "vitest";
import { isUuid } from "./persistence";
import { uid, uuidFromBytes } from "./uid";

// Bug fixed here: expo-crypto randomUUID throws over plain http on web, so
// ids fall back to a UUID built from random bytes.
describe("uuidFromBytes", () => {
  it("sets the v4 version and variant bits on all-zero and all-one bytes", () => {
    expect(uuidFromBytes(new Uint8Array(16))).toBe(
      "00000000-0000-4000-8000-000000000000",
    );
    expect(uuidFromBytes(new Uint8Array(16).fill(0xff))).toBe(
      "ffffffff-ffff-4fff-bfff-ffffffffffff",
    );
  });
});

describe("uid", () => {
  it("returns distinct UUIDs", () => {
    const ids = new Set(Array.from({ length: 50 }, uid));
    expect(ids.size).toBe(50);
    expect([...ids].every(isUuid)).toBe(true);
  });
});
