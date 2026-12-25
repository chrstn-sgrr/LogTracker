import fs from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { openFreshApp } from "./fixtures";

// Intent: LOGT-47 offline-web-app — manifest/icons, offline load and logging,
// dynamic route offline shells, on-demand pose image caching, and storage.persist().

async function waitForServiceWorkerControl(page: Page) {
  await page.evaluate(() => navigator.serviceWorker.ready);
  const controlled = await page.evaluate(() =>
    Boolean(navigator.serviceWorker.controller),
  );
  if (!controlled) {
    await page.reload();
  }
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      throw new Error("Service worker did not take control after reload");
    }
  });
}

test("offline: load, go offline, reload, open Log tab, log a set, come back online", async ({
  page,
  context,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await openFreshApp(page);
  await waitForServiceWorkerControl(page);

  await context.setOffline(true);
  await page.reload();

  // Open the Log tab explicitly (in case reload landed elsewhere) and log a set.
  await page.getByRole("tab", { name: "Log" }).click();
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await expect(page).toHaveURL(/\/workout\//);
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByPlaceholder("Search exercises").fill("Bench press");
  await page.getByRole("checkbox").first().click();
  await page.getByRole("button", { name: /^Add 1 exercise$/ }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByLabel("Weight in lb").first().fill("155");
  await page.getByLabel("Reps").first().fill("5");
  await page.getByRole("button", { name: "Mark set done" }).first().click();

  await expect(page.getByText(/1 of \d+ sets/)).toBeVisible();
  await expect(page.getByLabel("Weight in lb").first()).toHaveValue("155");

  await context.setOffline(false);
  await expect(page.getByLabel("Weight in lb").first()).toHaveValue("155");
  expect(pageErrors).toEqual([]);
});

test("offline: dynamic routes serve their static shell offline", async ({
  page,
  context,
}) => {
  await openFreshApp(page);
  await waitForServiceWorkerControl(page);

  await context.setOffline(true);
  for (const route of [
    "/workout/offline-id",
    "/session/offline-id",
    "/exercise/offline-id",
    "/folder/offline-id",
    "/template/offline-id",
  ]) {
    const response = await page.goto(route);
    expect(response?.status()).toBe(200);
    await expect(page.locator("#root")).toBeAttached();
  }
  await context.setOffline(false);
});

test("pwa: manifest, head tags, sw.js headers, precache rules, and pose image runtime cache", async ({
  page,
  context,
}) => {
  await openFreshApp(page);
  await waitForServiceWorkerControl(page);

  // Head tags
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute(
    "href",
    "/manifest.json",
  );
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    "href",
    "/apple-touch-icon.png",
  );
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute(
    "content",
    "#09090b",
  );

  // Manifest fields and sw.js no-cache header
  const manifestRes = await page.request.get("/manifest.json");
  expect(manifestRes.status()).toBe(200);
  const manifest = await manifestRes.json();
  expect(manifest.name).toBe("LogTracker");
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/");
  expect(manifest.background_color).toBe("#09090b");
  expect(manifest.theme_color).toBe("#09090b");
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual([
    "192x192",
    "512x512",
  ]);

  const swRes = await page.request.get("/sw.js");
  expect(swRes.status()).toBe(200);
  expect(swRes.headers()["cache-control"]).toContain("no-cache");

  // Verify precache manifest excludes pose images and includes rest-done.wav
  const swText = await swRes.text();
  expect(swText).toContain("rest-done.");
  expect(swText).not.toMatch(/poses\/[a-z0-9-]+\.[0-9a-f]+\.png/);

  // View an exercise pose picture online, then verify it is stored in pose-images cache
  await page.getByRole("tab", { name: "Exercises" }).click();
  await page.getByPlaceholder("Search exercises").fill("Bench press");
  await page.waitForTimeout(300);
  const cachedPoseUrls = await page.evaluate(async () => {
    const cache = await caches.open("pose-images");
    const keys = await cache.keys();
    return keys.map((k) => k.url);
  });
  expect(cachedPoseUrls.some((u) => u.includes("/assets/assets/poses/"))).toBe(
    true,
  );

  // Confirm pose picture still loads offline
  await context.setOffline(true);
  const firstPose = new URL(cachedPoseUrls[0]).pathname;
  const offlineOk = await page.evaluate(async (url) => {
    const res = await fetch(url);
    return res.ok;
  }, firstPose);
  expect(offlineOk).toBe(true);
  await context.setOffline(false);

  // Keep lint happy about unused fs/path if we don't need them
  expect(fs.existsSync(path.join(process.cwd(), "dist/sw.js"))).toBe(true);
});

test("storage: navigator.storage.persist() is called after finishing the first workout", async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as unknown as { __persistCalls: number }).__persistCalls = 0;
    const storage = navigator.storage ?? {};
    Object.defineProperty(navigator, "storage", {
      value: {
        ...storage,
        persist: async () => {
          (window as unknown as { __persistCalls: number }).__persistCalls += 1;
          return true;
        },
      },
      configurable: true,
    });
  });

  await openFreshApp(page);
  await page.getByRole("button", { name: "Start empty workout" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await page.getByPlaceholder("Search exercises").fill("Bench press");
  await page.getByRole("checkbox").first().click();
  await page.getByRole("button", { name: /^Add 1 exercise$/ }).click();
  await page.getByRole("button", { name: "Add set" }).click();
  await page.getByLabel("Weight in lb").first().fill("135");
  await page.getByLabel("Reps").first().fill("8");
  await page.getByRole("button", { name: "Mark set done" }).first().click();

  await page.getByRole("button", { name: "Finish workout" }).click();
  await page.getByRole("button", { name: "Save workout" }).click();
  await expect(page).toHaveURL(/\/$/);

  const calls = await page.evaluate(
    () => (window as unknown as { __persistCalls: number }).__persistCalls,
  );
  expect(calls).toBe(1);
});
