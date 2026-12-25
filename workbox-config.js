/** @type {import('workbox-cli').GenerateSWConfig} */
module.exports = {
  globDirectory: "dist",
  globPatterns: [
    "**/*.{html,js,css,ttf,woff2,ico,json,wav}",
    "icon-192.png",
    "icon-512.png",
    "apple-touch-icon.png",
  ],
  globIgnores: [
    "sw.js",
    "sw-extra.js",
    "workbox-*.js",
    "assets/assets/poses/**",
  ],
  swDest: "dist/sw.js",
  skipWaiting: false,
  clientsClaim: false,
  // Main Expo web entry bundle is ~2.8 MB, above Workbox's 2 MB default limit.
  maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
  ignoreURLParametersMatching: [/^utm_/, /^fbclid$/],
  navigateFallback: "/index.html",
  // Dynamic routes are handled offline in sw-extra.js so each gets its own static shell.
  navigateFallbackDenylist: [/^\/(workout|session|exercise|folder|template)\/[^/]+$/],
  importScripts: ["/sw-extra.js"],
  runtimeCaching: [
    {
      urlPattern: /\/assets\/assets\/poses\/.*\.png$/,
      handler: "CacheFirst",
      options: {
        cacheName: "pose-images",
        expiration: {
          maxEntries: 300,
          maxAgeSeconds: 30 * 24 * 60 * 60,
        },
        cacheableResponse: {
          statuses: [0, 200],
        },
      },
    },
  ],
};
