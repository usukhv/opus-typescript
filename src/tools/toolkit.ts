import type { Opus } from "../client.js";
import type { ToolDefinition } from "../generated/tools.js";
import { buildRequest, type FixedInput } from "./request.js";
import { errorResult, failureResult, successResult, type ToolResult } from "./result.js";
import { selectTools, type KeyContext, type SelectOptions, type SendMode } from "./select.js";
import type { OpusTool, ToolCallOptions } from "./source.js";

export type { OpusTool, ToolCallOptions, ToolSource } from "./source.js";
export { toolsOf } from "./source.js";

/** What the toolkit needs of a client: `request` to call, `me` for `Toolkit.forKey`. An `Opus` client is one. */
export type ToolkitClient = Pick<Opus, "request" | "me">;

/** Which tools a toolkit offers, and how it sends. */
export type ToolkitOptions = SelectOptions;

function retriesFor(definition: ToolDefinition, idempotencyKey: boolean): number | undefined {
  // A read, or a write the API deduplicates by its Idempotency-Key, may be repeated; any other write is sent once.
  const safe = definition.operation.method === "GET" || definition.annotations.readOnly || idempotencyKey;
  return safe ? undefined : 0;
}

function makeTool(client: ToolkitClient, definition: ToolDefinition, fixed: readonly FixedInput[]): OpusTool {
  const takesIdempotencyKey = definition.inputs.some((input) => input.in === "header");
  const call = async (args: unknown, options: ToolCallOptions = {}): Promise<ToolResult> => {
    try {
      const request = buildRequest(definition, args, fixed);
      const body = await client.request<unknown>(request.method, request.path, {
        query: request.query,
        body: request.body,
        options: {
          ...(request.idempotencyKey === undefined ? {} : { idempotencyKey: request.idempotencyKey }),
          ...(retriesFor(definition, takesIdempotencyKey) === 0 ? { maxRetries: 0 } : {}),
          ...(options.signal ? { signal: options.signal } : {}),
        },
      });
      return successResult(body, definition.untrusted);
    } catch (error) {
      if (options.signal?.aborted) throw error;
      return failureResult(error);
    }
  };
  return {
    name: definition.name,
    title: definition.title,
    description: definition.description,
    inputSchema: definition.inputSchema,
    definition,
    call,
  };
}

/**
 * The Opus API as agent tools: the catalogue the Opus MCP server serves (OpenAPI `x-opus-tool`), executed through
 * the SDK client, so every check (scope, workspace, accounts, caps, handoff, kill switch) stays on the server.
 *
 *     const toolkit = await Toolkit.forKey(opus, { mode: "suggest" });
 *     const result = await toolkit.call("get_conversation_context", { conversation_id: "conv_..." });
 *
 * Results wrap what end users wrote in `{"untrusted_content": ...}`, as the MCP server does.
 */
export class Toolkit {
  readonly tools: readonly OpusTool[];
  readonly mode: SendMode;
  readonly #byName: Map<string, OpusTool>;

  /** A toolkit filtered by the options alone; no request is made. */
  constructor(client: ToolkitClient, options: ToolkitOptions = {}) {
    this.mode = options.mode ?? "send";
    this.tools = selectTools(options).map(({ definition, fixed }) => makeTool(client, definition, fixed));
    this.#byName = new Map(this.tools.map((tool) => [tool.name, tool]));
  }

  /**
   * A toolkit of the tools the client's key may call (`GET /v1/me`), narrowed to its workspace and accounts. A key
   * with `message_mode: suggest` gets suggest mode; asking such a key for `mode: "send"` throws.
   */
  static async forKey(client: ToolkitClient, options: Omit<ToolkitOptions, "key"> = {}): Promise<Toolkit> {
    const me = await client.me.retrieve();
    const key: KeyContext = me.key;
    const suggestOnly = key.message_mode === "suggest";
    if (suggestOnly && options.mode === "send") {
      throw new TypeError('This key only suggests (message_mode: suggest): use mode "suggest" or leave mode out.');
    }
    return new Toolkit(client, { ...options, key, mode: options.mode ?? (suggestOnly ? "suggest" : "send") });
  }

  /** The tool named `name`, if the toolkit offers it. */
  get(name: string): OpusTool | undefined {
    return this.#byName.get(name);
  }

  /** Runs the tool named `name`; a name the toolkit does not offer is an `unknown_tool` result. */
  async call(name: string, args: unknown, options?: ToolCallOptions): Promise<ToolResult> {
    const tool = this.#byName.get(name);
    if (!tool) {
      const offered = this.tools.map((t) => t.name).join(", ");
      return errorResult({ code: "unknown_tool", message: `no tool named "${name}"; the tools are ${offered}`, retryable: false });
    }
    return tool.call(args, options);
  }
}
