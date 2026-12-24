import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Source: the connect brief says the client exists only when the Supabase URL,
// the publishable key and the Clerk key are all set, so keyless builds (CI, web
// deploy) still run, and that it sends Clerk's session token to Supabase.
const getToken = vi.fn();
let session: { getToken: typeof getToken } | null = null;
let clerkLoaded = true;
vi.mock("@clerk/expo", () => ({
  getClerkInstance: () => {
    if (!clerkLoaded) throw new Error("Clerk is not loaded");
    return { session };
  },
}));

async function loadClient() {
  vi.resetModules();
  return (await import("./supabase")).supabase;
}

function setEnv(supabaseUrl: string, supabaseKey: string, clerkKey: string) {
  vi.stubEnv("EXPO_PUBLIC_SUPABASE_URL", supabaseUrl);
  vi.stubEnv("EXPO_PUBLIC_SUPABASE_KEY", supabaseKey);
  vi.stubEnv("EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY", clerkKey);
}

const URL = "https://example.supabase.co";

beforeEach(() => {
  session = { getToken };
  clerkLoaded = true;
  getToken.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("supabase client", () => {
  it("is null with no keys", async () => {
    setEnv("", "", "");
    expect(await loadClient()).toBeNull();
  });

  it("is null with only the Supabase URL", async () => {
    setEnv(URL, "", "");
    expect(await loadClient()).toBeNull();
  });

  it("is null without the Clerk key", async () => {
    setEnv(URL, "sb_publishable_test", "");
    expect(await loadClient()).toBeNull();
  });

  it("is created with the Supabase URL, publishable key and Clerk key", async () => {
    setEnv(URL, "sb_publishable_test", "pk_test_x");
    expect(await loadClient()).not.toBeNull();
  });

  it("sends Clerk's session token as the bearer token", async () => {
    setEnv(URL, "sb_publishable_test", "pk_test_x");
    getToken.mockResolvedValue("clerk.session.jwt");
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = await loadClient();
    await client!.from("sessions").select("id");
    const headers = new Headers(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers,
    );
    expect(headers.get("authorization")).toBe("Bearer clerk.session.jwt");
    expect(headers.get("apikey")).toBe("sb_publishable_test");
  });

  it("sends the publishable key alone when signed out", async () => {
    setEnv(URL, "sb_publishable_test", "pk_test_x");
    session = null;
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = await loadClient();
    await client!.from("sessions").select("id");
    const headers = new Headers(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers,
    );
    expect(headers.get("authorization")).toBe("Bearer sb_publishable_test");
  });

  it("sends the publishable key alone before Clerk has loaded", async () => {
    setEnv(URL, "sb_publishable_test", "pk_test_x");
    clerkLoaded = false;
    const fetchMock = vi.fn(async () => new Response("[]", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const client = await loadClient();
    await client!.from("sessions").select("id");
    const headers = new Headers(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].headers,
    );
    expect(headers.get("authorization")).toBe("Bearer sb_publishable_test");
  });
});
