/**
 * @opusmn/sdk/mastra: the Opus toolkit as Mastra tools (`@mastra/core` 1).
 *
 *     import { Agent } from "@mastra/core/agent";
 *     import { Toolkit } from "@opusmn/sdk/tools";
 *     import { mastraTools } from "@opusmn/sdk/mastra";
 *
 *     const agent = new Agent({ id: "support", name: "Support", instructions, model, tools: mastraTools(toolkit) });
 *
 * `@mastra/core` is a peer dependency: install it yourself. Mastra takes Standard Schema, so each JSON schema is
 * wrapped with Mastra's own `toStandardSchema`. The model reads the text the Opus MCP server returns.
 * @license MIT
 */
import { toStandardSchema } from "@mastra/core/schema";
import { createTool } from "@mastra/core/tools";

import { toolsOf, type OpusTool, type ToolSource } from "../tools/source.js";

type MastraSchema = Parameters<typeof toStandardSchema>[0];

/** One Opus tool as a Mastra tool; its id is the tool's name. */
export function mastraTool(opusTool: OpusTool) {
  return createTool({
    id: opusTool.name,
    description: opusTool.description,
    inputSchema: toStandardSchema(opusTool.inputSchema as MastraSchema),
    execute: async (input, context) => (await opusTool.call(input, { signal: context?.abortSignal })).text,
  });
}

export type MastraTool = ReturnType<typeof mastraTool>;

/** Every tool of the source, keyed by name, for an `Agent`'s `tools`. */
export function mastraTools(source: ToolSource): Record<string, MastraTool> {
  return Object.fromEntries(toolsOf(source).map((opusTool) => [opusTool.name, mastraTool(opusTool)]));
}
