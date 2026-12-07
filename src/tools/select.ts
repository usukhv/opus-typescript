// Which tools a toolkit offers. The rules for a key are the MCP server's (services/api/internal/mcpserver/catalog.go)
// and decide only what is listed: every call still goes to the API with the client's key, and the API decides.
import {
  IMPLIED_SCOPES,
  LEGACY_SCOPE_GRANTS,
  TOOL_DEFINITIONS,
  TOOL_NAMES,
  type JsonObject,
  type JsonValue,
  type ToolDefinition,
  type ToolName,
} from "../generated/tools.js";
import type { FixedInput } from "./request.js";

/** `send` messages go out; `suggest` every message the toolkit sends is a draft a person approves. */
export type SendMode = "send" | "suggest";

/** What the toolkit reads of a key: the `key` of `GET /v1/me`. */
export interface KeyContext {
  readonly scopes: readonly string[];
  readonly kind?: string | null | undefined;
  readonly workspace_id?: string | null | undefined;
  readonly account_ids?: readonly string[] | null | undefined;
  readonly publish_mode?: string | null | undefined;
  readonly message_mode?: string | null | undefined;
}

export interface SelectOptions {
  /** Only these tools. Unknown names throw. */
  readonly include?: readonly ToolName[] | undefined;
  /** Never these tools. */
  readonly exclude?: readonly ToolName[] | undefined;
  /** Only the tools that change nothing. */
  readonly readOnly?: boolean | undefined;
  /** `suggest` turns `send_message` into drafts and leaves out the tools that send without a draft form. */
  readonly mode?: SendMode | undefined;
  /** Only the tools this key may call, narrowed to its workspace and accounts. */
  readonly key?: KeyContext | undefined;
}

/** A tool as a toolkit offers it: its definition, maybe narrowed, and the inputs it fixes. */
export interface SelectedTool {
  readonly definition: ToolDefinition;
  readonly fixed: readonly FixedInput[];
}

/**
 * The tools that send at once, without a draft form: the API refuses them to a suggest-only key
 * (`suggest_only_key`), and a suggest-mode toolkit does not offer them.
 */
export const DIRECT_SEND_TOOLS: readonly ToolName[] = ["reply_to_comment", "send_sms", "send_otp"];

/** The fine scopes an agent key never has, whatever it stores (`KeyKind` in the API reference). */
const AGENT_DENIED = ["keys:write"];

const SUGGEST_NOTE =
  " This toolkit is in suggest mode: every message is stored as a draft (status draft) that a person approves or " +
  "rejects; nothing reaches the person until then.";

/** The fine scopes a key has: legacy scopes expanded, implied scopes added, as the API checks a request. */
export function grantsOf(key: KeyContext): Set<string> {
  const grants = new Set<string>();
  for (const stored of key.scopes) {
    const direct = LEGACY_SCOPE_GRANTS[stored] ?? [stored];
    for (const fine of direct) {
      for (const scope of [fine, ...(IMPLIED_SCOPES[fine] ?? [])]) {
        if (!(key.kind === "agent" && AGENT_DENIED.includes(scope))) grants.add(scope);
      }
    }
  }
  return grants;
}

function visible(tool: ToolDefinition, key: KeyContext, grants: Set<string>): boolean {
  if (tool.scope !== null && !grants.has(tool.scope)) return false;
  const accountKey = Array.isArray(key.account_ids);
  const workspaceKey = typeof key.workspace_id === "string";
  if (tool.organizationKey && (accountKey || workspaceKey)) return false;
  if (tool.allAccountsKey && accountKey) return false;
  return !(tool.publisherOnly && key.publish_mode === "draft");
}

function withAccounts(property: JsonObject, ids: readonly string[]): JsonObject {
  const items = property.items;
  if (typeof items === "object" && items !== null && !Array.isArray(items)) {
    return { ...property, items: withAccounts(items as JsonObject, ids) };
  }
  return { ...property, enum: [...ids] };
}

function propertiesOf(tool: ToolDefinition): Record<string, JsonObject> {
  return (tool.inputSchema.properties ?? {}) as Record<string, JsonObject>;
}

/** A definition with only `names` of its inputs, each property passed through `edit`. */
function withInputs(tool: ToolDefinition, keep: (name: string) => boolean, edit = (_: string, p: JsonObject) => p): ToolDefinition {
  const properties = propertiesOf(tool);
  const inputs = tool.inputs.filter((input) => keep(input.name));
  const kept: Record<string, JsonValue> = {};
  for (const input of inputs) kept[input.name] = edit(input.name, properties[input.name] ?? {});
  const required = Array.isArray(tool.inputSchema.required)
    ? tool.inputSchema.required.filter((name) => typeof name === "string" && keep(name))
    : undefined;
  const schema: Record<string, JsonValue> = { ...tool.inputSchema, properties: kept };
  if (required !== undefined) schema.required = required;
  return { ...tool, inputs, inputSchema: schema };
}

/** Shows a restricted key what it can name: its accounts, and no workspace input when it is bound to one. */
function narrow(tool: ToolDefinition, key: KeyContext): ToolDefinition {
  const accounts = Array.isArray(key.account_ids) ? key.account_ids : null;
  const boundWorkspace = typeof key.workspace_id === "string";
  if (accounts === null && !boundWorkspace) return tool;
  const byName = new Map(tool.inputs.map((input) => [input.name, input]));
  const keep = (name: string) => {
    const input = byName.get(name);
    return !(input?.ref === "workspace" && boundWorkspace && !input.required);
  };
  const edit = (name: string, property: JsonObject) =>
    byName.get(name)?.ref === "account" && accounts !== null ? withAccounts(property, accounts) : property;
  return withInputs(tool, keep, edit);
}

/** In suggest mode `send_message` stores a draft: its `mode` is fixed, and the model is told. */
function suggest(tool: ToolDefinition): SelectedTool {
  const mode = tool.inputs.find((input) => input.name === "mode");
  if (!mode) return { definition: tool, fixed: [] };
  const definition = withInputs(tool, (name) => name !== "mode");
  return {
    definition: { ...definition, description: tool.description + SUGGEST_NOTE },
    fixed: [{ input: mode, value: "suggest" }],
  };
}

function checkNames(names: readonly string[] | undefined, option: string): void {
  for (const name of names ?? []) {
    if (!(TOOL_NAMES as readonly string[]).includes(name)) {
      throw new TypeError(`${option}: there is no tool named "${name}"; the tools are ${TOOL_NAMES.join(", ")}`);
    }
  }
}

/** The tools of the catalogue that pass the options, in catalogue order. */
export function selectTools(options: SelectOptions = {}): SelectedTool[] {
  checkNames(options.include, "include");
  checkNames(options.exclude, "exclude");
  const suggestMode = options.mode === "suggest";
  if (suggestMode) {
    const direct = options.include?.filter((name) => DIRECT_SEND_TOOLS.includes(name)) ?? [];
    if (direct.length > 0) {
      throw new TypeError(`include: ${direct.join(", ")} send at once without a draft, which suggest mode does not allow`);
    }
  }
  const grants = options.key ? grantsOf(options.key) : null;
  const out: SelectedTool[] = [];
  for (const tool of TOOL_DEFINITIONS) {
    if (options.include && !options.include.includes(tool.name)) continue;
    if (options.exclude?.includes(tool.name)) continue;
    if (options.readOnly && !tool.annotations.readOnly) continue;
    if (suggestMode && DIRECT_SEND_TOOLS.includes(tool.name)) continue;
    if (options.key && grants && !visible(tool, options.key, grants)) continue;
    const narrowed = options.key ? narrow(tool, options.key) : tool;
    out.push(suggestMode ? suggest(narrowed) : { definition: narrowed, fixed: [] });
  }
  return out;
}
