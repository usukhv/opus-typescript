/**
 * @opusmn/sdk/ai: the Opus toolkit as Vercel AI SDK tools (`ai` 7).
 *
 *     import { generateText } from "ai";
 *     import { Toolkit } from "@opusmn/sdk/tools";
 *     import { aiTools } from "@opusmn/sdk/ai";
 *
 *     const tools = aiTools(await Toolkit.forKey(opus));
 *     await generateText({ model, tools, prompt });
 *
 * `ai` is a peer dependency: install it yourself. Each tool's output is the toolkit's `ToolResult` (for your code and
 * UI); the model reads its `text`, the same text the Opus MCP server returns.
 * @license MIT
 */
import { jsonSchema, tool, type JSONSchema7, type Tool } from "ai";

import type { ToolResult } from "../tools/result.js";
import { toolsOf, type OpusTool, type ToolSource } from "../tools/source.js";

/** One Opus tool as an AI SDK tool. */
export function aiTool(opusTool: OpusTool): Tool<Record<string, unknown>, ToolResult> {
  // The catalogue's schemas are JSON Schema 2020-12 objects that stay within what draft-07 (JSONSchema7) can say.
  const inputSchema = jsonSchema<Record<string, unknown>>(opusTool.inputSchema as JSONSchema7);
  return tool<Record<string, unknown>, ToolResult, Record<string, never>>({
    description: opusTool.description,
    inputSchema,
    execute: (input, { abortSignal }) => opusTool.call(input, { signal: abortSignal }),
    toModelOutput: ({ output }) => ({ type: "text", value: output.text }),
  });
}

/** Every tool of the source, keyed by name, as the `tools` of `generateText`, `streamText` or an `Agent`. */
export function aiTools(source: ToolSource): Record<string, Tool<Record<string, unknown>, ToolResult>> {
  return Object.fromEntries(toolsOf(source).map((opusTool) => [opusTool.name, aiTool(opusTool)]));
}
