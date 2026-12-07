import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // examples/ is only there in the public repository, where each starter has its own config.
  { ignores: ["dist/**", "src/generated/**", "examples/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      globals: { console: "readonly", process: "readonly", URL: "readonly" },
    },
    rules: {
      "max-lines-per-function": ["error", { max: 50, skipBlankLines: true, skipComments: true }],
      "max-lines": ["error", { max: 400, skipBlankLines: true, skipComments: true }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
      // The runtime must stay free of Node built-ins so it runs on Bun, Deno and edge runtimes.
      "no-restricted-imports": ["error", { patterns: ["node:*"] }],
    },
  },
  {
    files: ["tests/**/*.ts", "scripts/**/*.mjs", "*.config.ts"],
    rules: { "max-lines-per-function": "off", "no-restricted-imports": "off" },
  },
);
