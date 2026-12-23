import { afterEach, describe, expect, it, vi } from "vitest";
import { isUuid } from "./persistence";
import { uid, uuidFromBytes } from "./uid";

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
  afterEach(() => {
    vi.doUnmock("expo-crypto");
    vi.resetModules();
  });

  it("returns distinct UUIDs", () => {
    const ids = new Set(Array.from({ length: 50 }, uid));
    expect(ids.size).toBe(50);
    expect([...ids].every(isUuid)).toBe(true);
  });

  it("still returns a UUID when randomUUID throws, as on web over plain http", async () => {
    vi.resetModules();
    vi.doMock("expo-crypto", () => ({
      randomUUID: () => {
        throw new Error("crypto.randomUUID needs a secure context");
      },
      getRandomValues: (array: Uint8Array<ArrayBuffer>) => globalThis.crypto.getRandomValues(array),
    }));
    const { uid: insecureUid } = await import("./uid");

    const ids = new Set(Array.from({ length: 20 }, insecureUid));

    expect(ids.size).toBe(20);
    expect([...ids].every(isUuid)).toBe(true);
  });
});
