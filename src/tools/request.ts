// Turns the arguments of a tool call into the request of its operation, as the MCP server does
// (services/api/internal/mcpserver/call.go): only what building the request needs is checked here (the argument
// exists, a path value can stand in a path). Whether the values are valid is the API's answer to give.
import type { JsonValue, ToolDefinition, ToolInput } from "../generated/tools.js";

/** The arguments cannot be turned into a request. `field` names the argument, so a model can correct the call. */
export class ToolArgumentError extends Error {
  override readonly name: string = "ToolArgumentError";
  readonly field: string | null;

  constructor(field: string | null, message: string) {
    super(message);
    this.field = field;
  }
}

/** An input whose value the toolkit sets itself, whatever the model sends (suggest mode's `mode`). */
export interface FixedInput {
  readonly input: ToolInput;
  readonly value: JsonValue;
}

export type QueryScalar = string | number | boolean;

export interface ToolRequest {
  readonly method: ToolDefinition["operation"]["method"];
  /** Under the client's base URL, ids filled in. */
  readonly path: string;
  readonly query: Record<string, QueryScalar>;
  /** The JSON body, or undefined when the operation takes none. */
  readonly body: Record<string, unknown> | undefined;
  readonly idempotencyKey: string | undefined;
}

interface Draft {
  path: string;
  query: Record<string, QueryScalar>;
  body: Record<string, unknown>;
  idempotencyKey: string | undefined;
}

function argumentsOf(args: unknown): Record<string, unknown> {
  if (args === undefined || args === null) return {};
  if (typeof args !== "object" || Array.isArray(args)) {
    throw new ToolArgumentError(null, "the arguments must be a JSON object");
  }
  return { ...(args as Record<string, unknown>) };
}

function hasControl(text: string): boolean {
  return [...text].some((ch) => {
    const code = ch.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
}

/** A path argument as one segment: a value that would change the path is refused, so no call leaves its route. */
function pathSegment(name: string, value: unknown): string {
  if (typeof value !== "string" || value === "") throw new ToolArgumentError(name, `"${name}" must be a non-empty string`);
  if (value === "." || value === ".." || /[/\\{}]/.test(value) || hasControl(value)) {
    throw new ToolArgumentError(name, `"${name}" is not a valid id`);
  }
  return encodeURIComponent(value);
}

function place(draft: Draft, input: ToolInput, value: unknown): void {
  switch (input.in) {
    case "body":
      draft.body[input.key] = value;
      return;
    case "path":
      draft.path = draft.path.replaceAll(`{${input.key}}`, pathSegment(input.name, value));
      return;
    case "query":
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
        throw new ToolArgumentError(input.name, `"${input.name}" must be a string, a number or a boolean`);
      }
      draft.query[input.key] = value;
      return;
    case "header":
      if (typeof value !== "string" || /[\r\n]/.test(value)) {
        throw new ToolArgumentError(input.name, `"${input.name}" must be a string of one line`);
      }
      draft.idempotencyKey = value;
      return;
  }
}

function inputNames(definition: ToolDefinition): string {
  const names = definition.inputs.map((input) => input.name);
  return names.length === 0 ? "no arguments" : names.join(", ");
}

/**
 * Builds the request of a call: defaults for left-out arguments, each argument where its input says, then the fixed
 * inputs. An argument the tool does not take is refused by name.
 */
export function buildRequest(definition: ToolDefinition, rawArgs: unknown, fixed: readonly FixedInput[] = []): ToolRequest {
  const args = argumentsOf(rawArgs);
  const offered = new Map(definition.inputs.map((input) => [input.name, input]));
  for (const [name, value] of Object.entries(definition.defaults)) {
    if (!(name in args) && offered.has(name)) args[name] = value;
  }
  const draft: Draft = { path: definition.operation.path, query: {}, body: {}, idempotencyKey: undefined };
  for (const name of Object.keys(args).sort()) {
    const input = offered.get(name);
    if (!input) {
      throw new ToolArgumentError(name, `unknown argument "${name}"; this tool takes: ${inputNames(definition)}`);
    }
    const value = args[name];
    if ((value === null || value === undefined) && input.in !== "body") continue;
    if (value !== undefined) place(draft, input, value);
  }
  for (const { input, value } of fixed) place(draft, input, value);
  if (draft.path.includes("{")) {
    const missing = definition.inputs.find((input) => input.in === "path" && draft.path.includes(`{${input.key}}`));
    throw new ToolArgumentError(missing?.name ?? null, missing ? `"${missing.name}" is required` : "a required id is missing");
  }
  return {
    method: definition.operation.method,
    path: draft.path,
    query: draft.query,
    body: definition.operation.hasBody ? draft.body : undefined,
    idempotencyKey: draft.idempotencyKey,
  };
}
