/**
 * @opusmn/sdk/openai-agents: the Opus toolkit as OpenAI Agents SDK function tools (`@openai/agents`).
 *
 *     import { Agent, run } from "@openai/agents";
 *     import { Toolkit } from "@opusmn/sdk/tools";
 *     import { openaiAgentsTools } from "@opusmn/sdk/openai-agents";
 *
 *     const agent = new Agent({ name: "Support", instructions, tools: openaiAgentsTools(await Toolkit.forKey(opus)) });
 *
 * `@openai/agents` is a peer dependency: install it yourself. The tools are not strict (`strict: false`): the
 * catalogue has optional inputs, which OpenAI's strict mode does not allow. The model reads the text the Opus MCP
 * server returns; an API error is that text too, never a thrown error.
 * @license MIT
 */
import { tool, type FunctionTool, type ToolInputParameters } from "@openai/agents";

import { toolsOf, type OpusTool, type ToolSource } from "../tools/source.js";

/** A JSON schema of a non-strict tool, as the SDK types it. */
type AgentsParameters = Extract<ToolInputParameters, { additionalProperties: true }>;

/** One Opus tool as an OpenAI Agents function tool. */
export function openaiAgentsTool(opusTool: OpusTool): FunctionTool<unknown, AgentsParameters, string> {
  // The SDK types a non-strict JSON schema with `additionalProperties: true`; at run time it sends any JSON schema
  // as given, and the catalogue's say `additionalProperties: false` so a model is told what it may not send.
  const parameters = opusTool.inputSchema as unknown as AgentsParameters;
  return tool({
    name: opusTool.name,
    description: opusTool.description,
    parameters,
    strict: false,
    execute: async (input, _context, details) => (await opusTool.call(input, { signal: details?.signal })).text,
  });
}

/** Every tool of the source, for an `Agent`'s `tools`. */
export function openaiAgentsTools(source: ToolSource): FunctionTool<unknown, AgentsParameters, string>[] {
  return toolsOf(source).map(openaiAgentsTool);
}
