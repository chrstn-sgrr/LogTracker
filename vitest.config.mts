import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "expo-crypto": fileURLToPath(
        new URL("./src/test-support/expo-crypto.ts", import.meta.url),
      ),
    },
  },
  test: {
    // The Playwright journeys in e2e/ run under `npm run e2e`, not Vitest.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
