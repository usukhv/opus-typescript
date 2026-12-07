import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The SDK is read from its source in this repository, so the tests need neither a build nor the network.
export default defineConfig({
  resolve: { alias: { "@opusmn/sdk": fileURLToPath(new URL("../../src/index.ts", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
