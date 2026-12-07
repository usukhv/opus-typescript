/**
 * @opusmn/sdk: the TypeScript client for the Opus API.
 * @license MIT
 */
import { Opus } from "./client.js";

export { Opus, ENVIRONMENTS, DEFAULT_MAX_RETRIES, DEFAULT_TIMEOUT_MS } from "./client.js";
export type { ClientOptions, Environment, RawRequest } from "./client.js";
export { API_VERSION, SDK_VERSION } from "./version.js";

export { APIPromise } from "./core/api-promise.js";
export type { APIResponse, RateLimit } from "./core/api-promise.js";
export { Page, PagePromise } from "./core/pagination.js";
export type { ListEnvelope } from "./core/pagination.js";
export type { HttpMethod, RequestOptions } from "./core/transport.js";
export { DEFAULT_POLL_INTERVAL_MS, DEFAULT_WAIT_TIMEOUT_MS } from "./core/poll.js";
export type { WaitOptions } from "./core/poll.js";

export {
  AuthenticationError,
  BadRequestError,
  ConflictError,
  InternalServerError,
  NotFoundError,
  OpusAPIError,
  OpusConnectionError,
  OpusError,
  OpusTimeoutError,
  OpusWaitTimeoutError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
  UnprocessableEntityError,
  WebhookVerificationError,
} from "./errors.js";
export type { ErrorCode, ErrorType, ProblemDetails } from "./errors.js";

export { EVENT_TYPES } from "./generated/operations.js";
export { DEFAULT_TOLERANCE_SECONDS, isKnownEventType, unwrapWebhook, verifyWebhook } from "./webhooks/verify.js";
export type { HeadersInput, RawBody, VerifyOptions, WebhookSecret } from "./webhooks/verify.js";
export { expressWebhookHandler, MAX_WEBHOOK_BODY_BYTES, webhookRouteHandler } from "./webhooks/handlers.js";
export type {
  ExpressWebhookOptions,
  NodeWebhookRequest,
  NodeWebhookResponse,
  WebhookHandlerOptions,
  WebhookRouteOptions,
} from "./webhooks/handlers.js";

export type * from "./types.js";

export default Opus;
