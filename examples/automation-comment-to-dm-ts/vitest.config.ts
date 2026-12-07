import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const sdk = (path: string) => fileURLToPath(new URL(`../../src/${path}`, import.meta.url));

// The SDK is read from its source in this repository, so the tests need neither a build nor the network.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^@opusmn\/sdk\/tools$/, replacement: sdk("tools/index.ts") },
      { find: /^@opusmn\/sdk$/, replacement: sdk("index.ts") },
    ],
  },
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
