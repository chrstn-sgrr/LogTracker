import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { historySnapshot, openFreshApp, seedSnapshot } from "./fixtures";

// Intent: LOGT-47 offline-web-app — manifest/icons, offline load and logging,
// dynamic route offline shells, on-demand pose image caching, waiting-worker
// Reload prompt, vercel.json no-cache headers, and per-browser storage.persist().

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

test("offline: dynamic routes serve their matching static shell from cache", async ({
  page,
  context,
}) => {
  await openFreshApp(page);
  await waitForServiceWorkerControl(page);

  await context.setOffline(true);
  for (const routeDir of [
    "workout",
    "session",
    "exercise",
    "folder",
    "template",
  ]) {
    const expectedHtml = fs.readFileSync(
      path.join(process.cwd(), "dist", routeDir, "[id].html"),
      "utf8",
    );
    const response = await page.goto(`/${routeDir}/offline-id`);
    expect(response?.status()).toBe(200);
    expect(await response?.text()).toBe(expectedHtml);
  }
  await context.setOffline(false);
});

test("pwa: manifest, head tags, vercel.json headers, precache rules, and pose cache", async ({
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

  // Manifest fields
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

  // Verify vercel.json configures no-cache headers for /sw.js and /sw-extra.js
  const vercelConfig = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "vercel.json"), "utf8"),
  ) as {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
  for (const source of ["/sw.js", "/sw-extra.js"]) {
    const entry = vercelConfig.headers.find((h) => h.source === source);
    const cacheControl = entry?.headers.find(
      (h) => h.key.toLowerCase() === "cache-control",
    )?.value;
    expect(cacheControl).toContain("no-cache");
  }

  // Verify precache manifest includes rest-done, Ionicons, and header icons,
  // excludes pose PNGs and unused icon fonts, and sets no maxAgeSeconds on poses.
  const swText = fs.readFileSync(
    path.join(process.cwd(), "dist", "sw.js"),
    "utf8",
  );
  expect(swText).toContain("rest-done.");
  expect(swText).toContain("Ionicons.");
  expect(swText).toContain("back-icon.");
  expect(swText).not.toContain("FontAwesome");
  expect(swText).not.toContain("MaterialIcons");
  expect(swText).not.toMatch(/poses\/[a-z0-9-]+\.[0-9a-f]+\.png/);
  expect(swText).not.toContain("maxAgeSeconds");

  // View an exercise pose picture online, then poll until pose-images cache stores it
  await page.getByRole("tab", { name: "Exercises" }).click();
  await page.getByPlaceholder("Search exercises").fill("Bench press");
  await expect
    .poll(async () =>
      page.evaluate(async () => {
        const cache = await caches.open("pose-images");
        const keys = await cache.keys();
        return keys
          .map((k) => k.url)
          .filter((u) => u.includes("/assets/assets/poses/"));
      }),
    )
    .not.toHaveLength(0);

  const cachedPoseUrls = await page.evaluate(async () => {
    const cache = await caches.open("pose-images");
    const keys = await cache.keys();
    return keys
      .map((k) => k.url)
      .filter((u) => u.includes("/assets/assets/poses/"));
  });

  // Confirm pose picture still loads offline
  await context.setOffline(true);
  const firstPose = new URL(cachedPoseUrls[0]).pathname;
  const offlineOk = await page.evaluate(async (url) => {
    const res = await fetch(url);
    return res.ok;
  }, firstPose);
  expect(offlineOk).toBe(true);
  await context.setOffline(false);
});

test("update: waiting worker hides Reload during an open workout, shows when idle, and activates on Reload", async ({
  page,
}) => {
  const distRoot = path.join(process.cwd(), "dist");
  const originalSw = fs.readFileSync(path.join(distRoot, "sw.js"), "utf8");
  const mimeTypes: Record<string, string> = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".png": "image/png",
    ".ttf": "font/ttf",
    ".ico": "image/x-icon",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".wav": "audio/wav",
  };
  const dyn = new Set(["workout", "session", "exercise", "folder", "template"]);
  let serveV2 = false;

  const server = http.createServer((req, res) => {
    const pathname = decodeURIComponent(
      new URL(req.url ?? "/", "http://127.0.0.1").pathname,
    );
    if (pathname === "/sw.js") {
      res.writeHead(200, {
        "content-type": "text/javascript",
        "cache-control": "no-cache, no-store, must-revalidate",
      });
      res.end(serveV2 ? `${originalSw}\n// sw-v2` : originalSw);
      return;
    }
    const parts = pathname.split("/").filter(Boolean);
    let file = path.join(distRoot, pathname);
    if (parts.length === 2 && dyn.has(parts[0])) {
      file = path.join(distRoot, parts[0], "[id].html");
    } else if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      if (fs.existsSync(`${file}.html`)) file = `${file}.html`;
      else if (fs.existsSync(path.join(file, "index.html"))) {
        file = path.join(file, "index.html");
      } else {
        file = path.join(distRoot, "index.html");
      }
    }
    res.writeHead(200, {
      "content-type":
        mimeTypes[path.extname(file)] ?? "application/octet-stream",
    });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;

  try {
    await page.goto(origin);
    await waitForServiceWorkerControl(page);

    // Start a workout so the new worker installs while a workout is open.
    await page.getByRole("button", { name: "Start empty workout" }).click();
    await expect(page).toHaveURL(/\/workout\//);

    // Flip the server to serve a byte-different sw.js and trigger an update.
    serveV2 = true;
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      if (!reg) throw new Error("Missing SW registration");
      await reg.update();
    });
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration("/sw.js");
          return Boolean(reg?.waiting);
        }),
      )
      .toBe(true);

    // During an open workout, the Reload prompt must stay hidden.
    await expect(page.getByRole("button", { name: "Reload" })).toHaveCount(0);

    // Discard the open workout to return idle; the Reload banner must now appear.
    await page.getByRole("button", { name: "Discard workout" }).click();
    await page.getByRole("button", { name: "Discard", exact: true }).click();
    await expect(page).toHaveURL(`${origin}/`);
    await expect(
      page.getByText("A new version of LogTracker is ready."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Reload" })).toBeVisible();

    // Clicking Reload activates the waiting worker and reloads the page.
    await Promise.all([
      page.waitForEvent("load"),
      page.getByRole("button", { name: "Reload" }).click(),
    ]);
    await expect
      .poll(() =>
        page.evaluate(async () => {
          const reg = await navigator.serviceWorker.getRegistration("/sw.js");
          return Boolean(navigator.serviceWorker.controller) && !reg?.waiting;
        }),
      )
      .toBe(true);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test("storage: navigator.storage.persist() is called once per browser even with existing history", async ({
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

  // Seed finished workouts as synced/imported history would on a new browser.
  await seedSnapshot(page, historySnapshot(Date.now()));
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
