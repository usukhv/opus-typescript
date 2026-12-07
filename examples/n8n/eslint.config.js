import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // code/ holds the bodies of n8n Code nodes: top-level return and await, and n8n's globals. The test runs them.
  { ignores: ["code/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { console: "readonly", process: "readonly", URL: "readonly" } },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
);
