import { defineConfig } from "tsup";

// One ESM and one CommonJS build with their own declaration files. The SDK has no runtime dependencies and
// uses only fetch and Web Crypto, so the same output runs on Node 20+, Bun, Deno and edge runtimes.
//
// `tools` is the agent toolkit; `ai`, `openai-agents`, `langchain` and `mastra` are its framework adapters. Each
// adapter imports only its framework, a peer dependency the build leaves external, so the core entry never loads one.
export default defineConfig({
  entry: {
    index: "src/index.ts",
    tools: "src/tools/index.ts",
    ai: "src/adapters/ai.ts",
    "openai-agents": "src/adapters/openai-agents.ts",
    langchain: "src/adapters/langchain.ts",
    mastra: "src/adapters/mastra.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  target: "es2022",
  platform: "neutral",
  sourcemap: true,
  clean: true,
  treeshake: true,
});
