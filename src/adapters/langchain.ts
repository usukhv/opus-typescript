/**
 * @opusmn/sdk/langchain: the Opus toolkit as LangChain tools (`@langchain/core` 1).
 *
 *     import { createAgent } from "langchain";
 *     import { Toolkit } from "@opusmn/sdk/tools";
 *     import { langchainTools } from "@opusmn/sdk/langchain";
 *
 *     const agent = createAgent({ model, tools: langchainTools(await Toolkit.forKey(opus)) });
 *
 * `@langchain/core` is a peer dependency: install it yourself. LangChain checks the arguments against the JSON
 * schema before the call; the model reads the text the Opus MCP server returns.
 * @license MIT
 */
import { DynamicStructuredTool } from "@langchain/core/tools";
import type { JsonSchema7Type } from "@langchain/core/utils/json_schema";

import { toolsOf, type OpusTool, type ToolSource } from "../tools/source.js";

/** One Opus tool as a LangChain structured tool. */
export function langchainTool(opusTool: OpusTool): DynamicStructuredTool<JsonSchema7Type> {
  return new DynamicStructuredTool<JsonSchema7Type>({
    name: opusTool.name,
    description: opusTool.description,
    schema: opusTool.inputSchema as JsonSchema7Type,
    func: async (input, _runManager, config) => (await opusTool.call(input, { signal: config?.signal })).text,
  });
}

/** Every tool of the source, for an agent's or a model's `tools`. */
export function langchainTools(source: ToolSource): DynamicStructuredTool<JsonSchema7Type>[] {
  return toolsOf(source).map(langchainTool);
}
