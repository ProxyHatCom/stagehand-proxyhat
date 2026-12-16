import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Examples import the package by name. CI runs tests before building dist.
export default defineConfig({
  resolve: {
    alias: { "stagehand-proxyhat": fileURLToPath(new URL("./src/index.ts", import.meta.url)) },
  },
});
