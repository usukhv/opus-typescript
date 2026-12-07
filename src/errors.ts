import type { components } from "./generated/openapi.js";

/** A stable machine code such as `outside_window`. Open: codes added later arrive as plain strings. */
export type ErrorCode = components["schemas"]["ErrorCode"];
/** The class of an error, to branch on before the code. Open like `ErrorCode`. */
export type ErrorType = components["schemas"]["ErrorType"];
/** An error body as the API sends it: RFC 9457 problem details with the Opus extensions. */
export type ProblemDetails = Partial<components["schemas"]["Error"]>;

const DOCS_ERRORS = "https://docs.opus.mn/errors/";

export interface OpusErrorInit {
  message: string;
  status?: number | undefined;
  code?: string | null | undefined;
  errorType?: string | null | undefined;
  requestId?: string | null | undefined;
  retryable?: boolean | undefined;
  retryAfter?: number | null | undefined;
  hint?: string | null | undefined;
  details?: Record<string, unknown> | null | undefined;
  docUrl?: string | null | undefined;
  field?: string | null | undefined;
  headers?: Headers | undefined;
  problem?: ProblemDetails | undefined;
  cause?: unknown;
}

/** Base of every error the SDK throws. Branch on `code` (or `errorType`), never on the message. */
export class OpusError extends Error {
  override readonly name: string = "OpusError";
  /** HTTP status, or undefined when no response arrived. */
  readonly status: number | undefined;
  readonly code: ErrorCode | null;
  readonly errorType: ErrorType | null;
  /** The `X-Request-Id` of the response; quote it when asking for support. */
  readonly requestId: string | null;
  /** True when the same request may succeed if repeated later. */
  readonly retryable: boolean;
  /** Seconds to wait before repeating, when the API said so. */
  readonly retryAfter: number | null;
  /** How to fix the request, for people and AI agents. */
  readonly hint: string | null;
  readonly details: Record<string, unknown> | null;
  /** Documentation page of the code. */
  readonly docUrl: string | null;
  /** The request field or header at fault, when known. */
  readonly field: string | null;
  readonly headers: Headers | undefined;
  /** The full error body, for members this class does not lift (`platform`, `title`, ...). */
  readonly problem: ProblemDetails | undefined;

  constructor(init: OpusErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause });
    this.status = init.status;
    this.code = init.code ?? null;
    this.errorType = init.errorType ?? null;
    this.requestId = init.requestId ?? null;
    this.retryable = init.retryable ?? false;
    this.retryAfter = init.retryAfter ?? null;
    this.hint = init.hint ?? null;
    this.details = init.details ?? null;
    this.docUrl = init.docUrl ?? null;
    this.field = init.field ?? null;
    this.headers = init.headers;
    this.problem = init.problem;
  }
}

/** The API answered with an error status. The subclasses name the common statuses. */
export class OpusAPIError extends OpusError {
  override readonly name: string = "OpusAPIError";
  declare readonly status: number;
}
export class BadRequestError extends OpusAPIError {
  override readonly name: string = "BadRequestError";
}
export class AuthenticationError extends OpusAPIError {
  override readonly name: string = "AuthenticationError";
}
/**
 * 402: the send costs money the prepaid balance or the monthly spend limit does not cover (`errorType`
 * `billing`: `insufficient_balance`, `spend_limit_reached`, `billing_account_required`). Never retried: add
 * money, raise the limit or wait for the next month.
 */
export class PaymentRequiredError extends OpusAPIError {
  override readonly name: string = "PaymentRequiredError";
}
export class PermissionDeniedError extends OpusAPIError {
  override readonly name: string = "PermissionDeniedError";
}
export class NotFoundError extends OpusAPIError {
  override readonly name: string = "NotFoundError";
}
export class ConflictError extends OpusAPIError {
  override readonly name: string = "ConflictError";
}
export class UnprocessableEntityError extends OpusAPIError {
  override readonly name: string = "UnprocessableEntityError";
}
export class RateLimitError extends OpusAPIError {
  override readonly name: string = "RateLimitError";
}
export class InternalServerError extends OpusAPIError {
  override readonly name: string = "InternalServerError";
}

/** No response arrived: DNS, TCP, TLS or a reset connection. Retried by default. */
export class OpusConnectionError extends OpusError {
  override readonly name: string = "OpusConnectionError";
}
/** No response within the timeout. Retried by default. */
export class OpusTimeoutError extends OpusConnectionError {
  override readonly name: string = "OpusTimeoutError";
}
/**
 * A `waitFor` or `sendAndWait` helper gave up before the resource reached a final state. Nothing failed: the
 * resource is still in progress, and `resource` holds it as last seen. Follow it with webhooks or wait again.
 */
export class OpusWaitTimeoutError<T = unknown> extends OpusError {
  override readonly name: string = "OpusWaitTimeoutError";
  /** The resource as the last poll returned it. */
  readonly resource: T;

  constructor(init: OpusErrorInit & { resource: T }) {
    super(init);
    this.resource = init.resource;
  }
}
/** A webhook's signature, timestamp or body did not verify. Answer the request with 400. */
export class WebhookVerificationError extends OpusError {
  override readonly name: string = "WebhookVerificationError";
}

const BY_STATUS: Record<number, typeof OpusAPIError> = {
  400: BadRequestError,
  401: AuthenticationError,
  402: PaymentRequiredError,
  403: PermissionDeniedError,
  404: NotFoundError,
  409: ConflictError,
  422: UnprocessableEntityError,
  429: RateLimitError,
};

function errorClassFor(status: number): typeof OpusAPIError {
  return BY_STATUS[status] ?? (status >= 500 ? InternalServerError : OpusAPIError);
}

/** Seconds from a Retry-After header: delta seconds or an HTTP date. */
export function parseRetryAfter(value: string | null, now = Date.now()): number | null {
  if (value === null || value.trim() === "") return null;
  if (/^\d+$/.test(value.trim())) return Number(value.trim());
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : Math.max(0, Math.ceil((at - now) / 1000));
}

function parseProblem(text: string): ProblemDetails | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as ProblemDetails) : undefined;
  } catch {
    return undefined;
  }
}

function docUrlOf(problem: ProblemDetails | undefined): string | null {
  if (typeof problem?.type === "string" && /^https?:\/\//.test(problem.type)) return problem.type;
  return typeof problem?.code === "string" ? DOCS_ERRORS + problem.code : null;
}

function messageOf(status: number, statusText: string, problem: ProblemDetails | undefined): string {
  const text = problem?.detail ?? problem?.error ?? problem?.title ?? (statusText || "request failed");
  return problem?.code ? `${status} ${problem.code}: ${text}` : `${status} ${text}`;
}

/** Builds the typed error of an error response from its status, headers and body text. */
export function errorFromResponse(response: Response, bodyText: string): OpusAPIError {
  const problem = parseProblem(bodyText);
  const status = response.status;
  const ErrorClass = errorClassFor(status);
  return new ErrorClass({
    message: messageOf(status, response.statusText, problem),
    status,
    code: problem?.code,
    errorType: problem?.error_type,
    requestId: problem?.request_id ?? response.headers.get("x-request-id"),
    retryable: problem?.retryable ?? (status === 408 || status === 429 || status >= 500),
    retryAfter: problem?.retry_after ?? parseRetryAfter(response.headers.get("retry-after")),
    hint: problem?.hint,
    details: problem?.details as Record<string, unknown> | null | undefined,
    docUrl: docUrlOf(problem),
    field: problem?.field,
    headers: response.headers,
    problem,
  });
}
