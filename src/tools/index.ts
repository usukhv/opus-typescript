/**
 * @opusmn/sdk/tools: the Opus API as agent tools, from the same definitions the Opus MCP server serves.
 *
 *     import Opus from "@opusmn/sdk";
 *     import { Toolkit } from "@opusmn/sdk/tools";
 *
 *     const toolkit = await Toolkit.forKey(new Opus(), { mode: "suggest" });
 *
 * The framework adapters (`@opusmn/sdk/ai`, `@opusmn/sdk/openai-agents`, `@opusmn/sdk/langchain`, `@opusmn/sdk/mastra`) turn a
 * toolkit into that framework's tools.
 * @license MIT
 */
export { Toolkit } from "./toolkit.js";
export type { OpusTool, ToolCallOptions, ToolkitClient, ToolkitOptions, ToolSource } from "./toolkit.js";
export { DIRECT_SEND_TOOLS, grantsOf, selectTools } from "./select.js";
export type { KeyContext, SelectedTool, SelectOptions, SendMode } from "./select.js";
export { buildRequest, ToolArgumentError } from "./request.js";
export type { FixedInput, QueryScalar, ToolRequest } from "./request.js";
export { errorResult, failureResult, successResult } from "./result.js";
export type { ToolError, ToolResult } from "./result.js";
export { markUntrusted, UNTRUSTED_KEY, UNTRUSTED_NOTICE } from "./untrusted.js";
export { IMPLIED_SCOPES, LEGACY_SCOPE_GRANTS, TOOL_DEFINITIONS, TOOL_NAMES } from "../generated/tools.js";
export type { JsonObject, JsonValue, ToolDefinition, ToolInput, ToolInputLocation, ToolName } from "../generated/tools.js";
