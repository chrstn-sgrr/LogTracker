import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "expo-crypto": fileURLToPath(
        new URL("./src/test-support/expo-crypto.ts", import.meta.url),
      ),
    },
  },
});
