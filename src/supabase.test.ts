import { afterEach, describe, expect, it, vi } from "vitest";

// Source: the setup brief says the client exists only when both the URL and
// the publishable key are set, so keyless builds (CI, web deploy) still run.
vi.mock("@react-native-async-storage/async-storage", () => ({
  default: { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() },
}));

async function loadClient() {
  vi.resetModules();
  return (await import("./supabase")).supabase;
}

afterEach(() => vi.unstubAllEnvs());

describe("supabase client", () => {
  it("is null with no keys", async () => {
    vi.stubEnv("EXPO_PUBLIC_SUPABASE_URL", "");
    vi.stubEnv("EXPO_PUBLIC_SUPABASE_KEY", "");
    expect(await loadClient()).toBeNull();
  });

  it("is null with only the URL", async () => {
    vi.stubEnv("EXPO_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("EXPO_PUBLIC_SUPABASE_KEY", "");
    expect(await loadClient()).toBeNull();
  });

  it("is created with both the URL and the key", async () => {
    vi.stubEnv("EXPO_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("EXPO_PUBLIC_SUPABASE_KEY", "sb_publishable_test");
    expect(await loadClient()).not.toBeNull();
  });
});
