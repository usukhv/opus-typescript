import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { hasGo, loadSpec, publicSpecFile } from "../scripts/generate.mjs";
import { loadTools, publicToolsFile, renderTools, toolsFile } from "../scripts/generate-tools.mjs";
import { operations } from "../src/generated/operations.js";
import { TOOL_DEFINITIONS, TOOL_NAMES } from "../src/generated/tools.js";
import { DIRECT_SEND_TOOLS, UNTRUSTED_KEY, UNTRUSTED_NOTICE } from "../src/tools/index.js";

// The catalogue comes from `go run ./cmd/mcp -tools`. Without Go (and without OPUS_TOOLS_FILE and OPUS_OPENAPI_FILE,
// or the public repository's openapi/) the check is skipped locally; in CI it fails, so a stale
// src/generated/tools.ts never merges.
const fromFiles = Boolean(process.env.OPUS_TOOLS_FILE && process.env.OPUS_OPENAPI_FILE);
const canGenerate = fromFiles || (existsSync(publicToolsFile) && existsSync(publicSpecFile)) || hasGo();
if (!canGenerate && process.env.CI) {
  throw new Error("CI needs Go (or OPUS_TOOLS_FILE and OPUS_OPENAPI_FILE) to check src/generated/tools.ts");
}

const repoRoot = join(import.meta.dirname, "..", "..", "..");

describe.skipIf(!canGenerate)("generated tool catalogue", () => {
  it("matches what the MCP server serves; run `pnpm -C sdks/typescript generate` when this fails", () => {
    const content = renderTools(loadTools(), loadSpec());
    expect(readFileSync(toolsFile, "utf8"), "src/generated/tools.ts is stale").toBe(content);
  });
});

describe("tool catalogue", () => {
  it("names every tool once, in order", () => {
    expect(TOOL_DEFINITIONS.map((d) => d.name)).toEqual([...TOOL_NAMES]);
    expect([...TOOL_NAMES].sort()).toEqual([...TOOL_NAMES]);
    expect(new Set(TOOL_NAMES).size).toBe(TOOL_NAMES.length);
  });

  it("points each tool at an operation of the SDK, with the same method and path", () => {
    for (const definition of TOOL_DEFINITIONS) {
      const op = operations[definition.operation.id as keyof typeof operations];
      expect(op, `${definition.name}: ${definition.operation.id} is not in the operation map`).toBeDefined();
      expect(op.method).toBe(definition.operation.method);
      expect(op.path).toBe(definition.operation.path);
      const takesKey = definition.inputs.some((input) => input.in === "header");
      expect(takesKey, `${definition.name} and its operation disagree on Idempotency-Key`).toBe(op.idempotencyKey);
    }
  });

  it("describes each input in the schema, as a closed object", () => {
    for (const definition of TOOL_DEFINITIONS) {
      const schema = definition.inputSchema;
      expect(schema.type).toBe("object");
      expect(schema.additionalProperties).toBe(false);
      const properties = Object.keys((schema.properties ?? {}) as object).sort();
      expect(properties).toEqual(definition.inputs.map((input) => input.name).sort());
    }
  });

  it("knows the tools that send without a draft", () => {
    for (const name of DIRECT_SEND_TOOLS) {
      const definition = TOOL_DEFINITIONS.find((d) => d.name === name);
      expect(definition?.annotations.openWorld).toBe(true);
      expect(definition?.annotations.readOnly).toBe(false);
    }
  });
});

/** The value of a Go constant made of raw string literals and the name of another constant, joined by `+`. */
function goConstant(source: string, name: string, values: Record<string, string>): string {
  const start = source.indexOf(`\t${name} = `);
  if (start < 0) throw new Error(`no constant ${name}`);
  const expression = source.slice(start + name.length + 4, source.indexOf("\n\n", start));
  return expression
    .split("+")
    .map((part) => part.trim())
    .map((part) => (part.startsWith("`") ? part.slice(1, -1) : part.startsWith('"') ? JSON.parse(part) : values[part]))
    .join("");
}

const resultGo = join(repoRoot, "services", "api", "internal", "mcpserver", "result.go");

// The public SDK repository has no server source; the private repository's CI runs this check.
describe.skipIf(!existsSync(resultGo))("untrusted content", () => {
  it("is wrapped with the MCP server's key and notice", () => {
    const source = readFileSync(resultGo, "utf8");
    const key = goConstant(source, "untrustedKey", {});
    expect(UNTRUSTED_KEY).toBe(key);
    expect(UNTRUSTED_NOTICE).toBe(goConstant(source, "untrustedNotice", { untrustedKey: key }));
  });
});
