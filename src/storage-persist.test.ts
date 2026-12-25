import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PERSIST_ASKED_KEY,
  requestPersistentStorage,
  requestPersistentStorageOnce,
} from "./storage-persist";

// Intent: Step 4 of LOGT-47 offline-web-app — request persistent storage on web
// once per browser after a finished workout without throwing where unsupported.

describe("requestPersistentStorage", () => {
  const originalNavigator = globalThis.navigator;
  const originalWindow = globalThis.window;

  afterEach(() => {
    Object.defineProperty(globalThis, "navigator", {
      value: originalNavigator,
      configurable: true,
    });
    Object.defineProperty(globalThis, "window", {
      value: originalWindow,
      configurable: true,
    });
  });

  function mockLocalStorage() {
    const map = new Map<string, string>();
    const localStorage = {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => {
        map.set(k, v);
      },
      removeItem: (k: string) => {
        map.delete(k);
      },
    };
    Object.defineProperty(globalThis, "window", {
      value: { localStorage },
      configurable: true,
    });
    return map;
  }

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

  it("requests persistent storage only once per browser via localStorage flag", async () => {
    const store = mockLocalStorage();
    const persist = vi.fn().mockResolvedValue(true);
    Object.defineProperty(globalThis, "navigator", {
      value: { storage: { persist } },
      configurable: true,
    });

    await expect(requestPersistentStorageOnce()).resolves.toBe(true);
    expect(store.get(PERSIST_ASKED_KEY)).toBe("1");
    expect(persist).toHaveBeenCalledTimes(1);

    await expect(requestPersistentStorageOnce()).resolves.toBe(false);
    expect(persist).toHaveBeenCalledTimes(1);
  });
});
