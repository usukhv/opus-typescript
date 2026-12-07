import { defineConfig } from "vitest/config";

// Its own config, so vitest never takes a parent directory's (the SDK's, in the public TypeScript repository).
export default defineConfig({
  test: { include: ["test/**/*.test.ts"], environment: "node" },
});
