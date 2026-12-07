import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // The spec freshness test runs `go run` once, which can take a while on a cold build cache.
    testTimeout: 120_000,
  },
});
