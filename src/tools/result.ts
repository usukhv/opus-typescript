// What a tool call tells the model, in the shape of the Opus MCP server's results
// (services/api/internal/mcpserver/result.go): the API's JSON on success, the API's error code, hint and docs
// link on failure. Errors are results, not exceptions, so a framework hands them to the model to act on.
import { ToolArgumentError } from "./request.js";
import { markUntrusted, UNTRUSTED_NOTICE } from "./untrusted.js";

const DOCS_ERRORS = "https://docs.opus.mn/errors/";

/** The error of a failed call, as the model sees it (snake_case, like the API's own errors). */
export interface ToolError {
  /** The API's stable code, or the toolkit's own: `invalid_input`, `api_unreachable`, `upstream_error`. */
  readonly code: string;
  readonly message: string;
  readonly hint?: string;
  readonly doc_url?: string;
  readonly status?: number;
  readonly retryable: boolean;
  readonly retry_after?: number;
  readonly field?: string;
  readonly details?: Record<string, unknown>;
  readonly request_id?: string;
}

export type ToolResult =
  | {
      readonly ok: true;
      /** The API's answer, with every value at an untrusted path wrapped in `{"untrusted_content": ...}`. */
      readonly data: unknown;
      /** True when `data` holds wrapped values; `text` then starts with the notice. */
      readonly untrusted: boolean;
      /** What a model reads: the JSON of `data`, after the notice when `untrusted`. */
      readonly text: string;
    }
  | {
      readonly ok: false;
      readonly error: ToolError;
      /** `Error <code>: <message>`, the hint, the docs link and the error as JSON. */
      readonly text: string;
    };

/** The members of the SDK's OpusError the toolkit reads; matched by shape, so any copy of the SDK's classes works. */
interface OpusErrorLike {
  message: string;
  status: number | undefined;
  code: string | null;
  hint: string | null;
  docUrl: string | null;
  retryable: boolean;
  retryAfter: number | null;
  field: string | null;
  details: Record<string, unknown> | null;
  requestId: string | null;
  problem?: { detail?: unknown } | undefined;
}

function isOpusError(error: unknown): error is OpusErrorLike {
  return error instanceof Error && "retryable" in error && "hint" in error && "requestId" in error;
}

export function successResult(body: unknown, untrustedPaths: readonly string[]): ToolResult {
  const data = body === undefined || body === null || body === "" ? { ok: true } : body;
  const untrusted = markUntrusted(data, untrustedPaths);
  const json = JSON.stringify(data);
  return { ok: true, data, untrusted, text: untrusted ? `${UNTRUSTED_NOTICE}\n\n${json}` : json };
}

export function errorResult(error: ToolError): ToolResult {
  const lines = [`Error ${error.code}: ${error.message}`];
  if (error.hint) lines.push(`Hint: ${error.hint}`);
  if (error.retry_after !== undefined) lines.push(`Retry after ${error.retry_after} seconds.`);
  if (error.doc_url) lines.push(`Docs: ${error.doc_url}`);
  const text = `${lines.join("\n")}\n\n${JSON.stringify({ error })}`;
  return { ok: false, error, text };
}

function apiError(error: OpusErrorLike): ToolError {
  if (error.status === undefined) {
    return {
      code: "api_unreachable",
      message: "the Opus API did not answer",
      hint: "Nothing was changed if this was a read. For a write, repeat the call with the same idempotency_key.",
      retryable: true,
    };
  }
  const detail = typeof error.problem?.detail === "string" ? error.problem.detail : error.message;
  const out: { -readonly [K in keyof ToolError]: ToolError[K] } = {
    code: error.code ?? "upstream_error",
    message: error.code ? detail : `the Opus API answered with status ${error.status} and no error details`,
    status: error.status,
    retryable: error.retryable,
  };
  if (error.hint) out.hint = error.hint;
  if (error.docUrl) out.doc_url = error.docUrl;
  if (error.retryAfter !== null) out.retry_after = error.retryAfter;
  if (error.field) out.field = error.field;
  if (error.details) out.details = error.details;
  if (error.requestId) out.request_id = error.requestId;
  return out;
}

/**
 * The result of a call that threw: an argument the toolkit could not place, or an error of the API or the network.
 * Anything else (an abort, a bug) is not the model's to handle and is thrown again.
 */
export function failureResult(error: unknown): ToolResult {
  if (error instanceof ToolArgumentError) {
    const out: ToolError = { code: "invalid_input", message: error.message, doc_url: DOCS_ERRORS + "invalid_input", retryable: false };
    return errorResult(error.field ? { ...out, field: error.field } : out);
  }
  if (isOpusError(error)) return errorResult(apiError(error));
  throw error;
}
