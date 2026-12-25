import { afterEach, describe, expect, it, vi } from "vitest";
import { requestPersistentStorage } from "./storage-persist";

// Intent: Step 4 of LOGT-47 offline-web-app — request persistent storage on web
// after the first finished workout without throwing where unsupported.

describe("requestPersistentStorage", () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
  });

  it("calls navigator.storage.persist() when supported and returns its result", async () => {
    const persist = vi.fn().mockResolvedValue(true);
    Object.defineProperty(globalThis, "navigator", {
      value: { storage: { persist } },
      configurable: true,
    });

    await expect(requestPersistentStorage()).resolves.toBe(true);
    expect(persist).toHaveBeenCalledTimes(1);
  });

  it("returns false without throwing when navigator.storage.persist is missing", async () => {
    Object.defineProperty(globalThis, "navigator", {
      value: {},
      configurable: true,
    });

    await expect(requestPersistentStorage()).resolves.toBe(false);
  });

  it("returns false without throwing when persist() rejects", async () => {
    const persist = vi.fn().mockRejectedValue(new Error("blocked"));
    Object.defineProperty(globalThis, "navigator", {
      value: { storage: { persist } },
      configurable: true,
    });

    await expect(requestPersistentStorage()).resolves.toBe(false);
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
