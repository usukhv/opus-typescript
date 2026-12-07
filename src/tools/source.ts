// What the framework adapters read of a toolkit. Kept apart from the toolkit itself, so an adapter's build does not
// carry the catalogue: the tools it adapts already hold their definitions.
import type { JsonObject, ToolDefinition, ToolName } from "../generated/tools.js";
import type { ToolResult } from "./result.js";

export interface ToolCallOptions {
  /** Cancels the call. */
  signal?: AbortSignal | undefined;
}

/** One tool, ready for an agent framework: what the model sees, and `call` to run it through the SDK client. */
export interface OpusTool {
  readonly name: ToolName;
  readonly title: string;
  readonly description: string;
  /** A self-contained JSON Schema (2020-12) object, `additionalProperties: false`. */
  readonly inputSchema: JsonObject;
  readonly definition: ToolDefinition;
  /**
   * Runs the tool: one request to its operation with the client's key. A failure is a result (`ok: false`) with the
   * API's code, hint and docs link, for the model to act on; only an abort or a bug throws.
   */
  call(args: unknown, options?: ToolCallOptions): Promise<ToolResult>;
}

/** What an adapter turns into framework tools: a `Toolkit`, or any list of its tools. */
export type ToolSource = { readonly tools: readonly OpusTool[] } | readonly OpusTool[];

/** The tools of a source. */
export function toolsOf(source: ToolSource): readonly OpusTool[] {
  return Array.isArray(source) ? source : (source as { readonly tools: readonly OpusTool[] }).tools;
}
