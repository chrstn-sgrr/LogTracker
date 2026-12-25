// Loaded by the generated Workbox service worker before Workbox registers its own handlers.
// Serves precached static shells first for dynamic routes, mirroring vercel.json.

const DYNAMIC_ROUTE_PATTERN =
  /^\/(workout|session|exercise|folder|template)\/[^/]+$/;

async function matchPrecachedShell(pathname) {
  const match = DYNAMIC_ROUTE_PATTERN.exec(pathname);
  if (!match) return undefined;
  const route = match[1];
  const candidates = [`/${route}/[id].html`, `/${route}/%5Bid%5D.html`];
  for (const candidate of candidates) {
    const response = await caches.match(candidate, { ignoreSearch: true });
    if (response) return response;
  }
  return caches.match("/index.html", { ignoreSearch: true });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!DYNAMIC_ROUTE_PATTERN.test(url.pathname)) return;

  event.respondWith(
    (async () => {
      // Answer from the active worker's precached shell first so weak gym
      // signal never blocks navigation and deploys cannot mix code mid-workout.
      const shell = await matchPrecachedShell(url.pathname);
      if (shell) return shell;
      return fetch(request);
    })(),
  );
});
