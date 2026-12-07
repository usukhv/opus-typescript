// Webhook receivers for common frameworks. Neither imports its framework: the fetch-style handler uses the
// standard Request and Response, the Node one a structural subset of http.IncomingMessage and ServerResponse.
import { envWebhookSecrets } from "../core/env.js";
import { OpusError, WebhookVerificationError } from "../errors.js";
import type { WebhookEvent } from "../types.js";
import { headerValue, unwrapWebhook, type HeadersInput, type RawBody, type WebhookSecret } from "./verify.js";

export interface WebhookHandlerOptions {
  /**
   * The endpoint's secret, or several while a rotated secret overlaps. Defaults to OPUS_WEBHOOK_SECRET (several
   * separated by commas), read on each request.
   */
  secret?: WebhookSecret | undefined;
  /** Largest accepted age of the signature in seconds. Default 300. */
  toleranceSeconds?: number | undefined;
}

/**
 * Bodies larger than this are refused with 413 before anything is verified: by their Content-Length when it
 * says so, otherwise as soon as the bytes read pass it. An Opus event is far smaller.
 */
export const MAX_WEBHOOK_BODY_BYTES = 5 * 1024 * 1024;

const JSON_HEADERS = { "content-type": "application/json" };
const TOO_LARGE = JSON.stringify({ error: "body too large" });

class BodyTooLarge extends Error {}

/** True when a Content-Length header announces more than the cap. A missing or malformed one decides nothing. */
function declaresTooLarge(contentLength: string | null): boolean {
  return contentLength !== null && /^\d+$/.test(contentLength.trim()) && Number(contentLength) > MAX_WEBHOOK_BODY_BYTES;
}

function joinChunks(chunks: Uint8Array[], size: number): Uint8Array {
  const out = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

/** Reads a fetch request's body with a running byte count, and stops reading once it passes the cap. */
async function readCapped(request: Request): Promise<Uint8Array> {
  if (declaresTooLarge(request.headers.get("content-length"))) throw new BodyTooLarge();
  if (request.body === null) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return joinChunks(chunks, size);
    size += value.length;
    if (size > MAX_WEBHOOK_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw new BodyTooLarge();
    }
    chunks.push(value);
  }
}

function secretsOf(options: WebhookHandlerOptions): WebhookSecret {
  const secret = options.secret ?? envWebhookSecrets();
  if (secret.length === 0) {
    throw new OpusError({ message: "No webhook secret: pass `secret` or set OPUS_WEBHOOK_SECRET." });
  }
  return secret;
}

function errorBody(error: WebhookVerificationError): string {
  return JSON.stringify({ error: error.message });
}

export interface WebhookRouteOptions extends WebhookHandlerOptions {
  /**
   * Called with the verified event. Return nothing for a `204`, or your own Response. An error it throws is not
   * caught: the framework answers 5xx and Opus retries the delivery.
   */
  onEvent(event: WebhookEvent, request: Request): void | Response | Promise<void | Response>;
}

/**
 * A fetch-style receiver: a Next.js App Router route handler (`export const POST = webhookRouteHandler({...})`),
 * and the same on Cloudflare Workers, Bun, Deno and Hono. It reads the raw body itself (413 past
 * `MAX_WEBHOOK_BODY_BYTES`), answers 400 to a request that does not verify and hands the typed event to
 * `onEvent`.
 */
export function webhookRouteHandler(options: WebhookRouteOptions): (request: Request) => Promise<Response> {
  return async (request) => {
    const secret = secretsOf(options);
    let event: WebhookEvent;
    try {
      const body = await readCapped(request);
      event = await unwrapWebhook(body, request.headers, secret, { toleranceSeconds: options.toleranceSeconds });
    } catch (error) {
      if (error instanceof BodyTooLarge) return new Response(TOO_LARGE, { status: 413, headers: JSON_HEADERS });
      if (!(error instanceof WebhookVerificationError)) throw error;
      return new Response(errorBody(error), { status: 400, headers: JSON_HEADERS });
    }
    return (await options.onEvent(event, request)) ?? new Response(null, { status: 204 });
  };
}

/** What the Node handler needs of `http.IncomingMessage` (and so of an Express request). */
export interface NodeWebhookRequest {
  headers: Record<string, string | string[] | undefined>;
  /** Set by a body parser. Only a raw one is usable: `express.raw({ type: "application/json" })`. */
  body?: unknown;
  on?(event: string, listener: (chunk?: unknown) => void): unknown;
}

/** What the Node handler needs of `http.ServerResponse` (and so of an Express response). */
export interface NodeWebhookResponse {
  statusCode: number;
  headersSent?: boolean;
  setHeader(name: string, value: string): unknown;
  end(body?: string): unknown;
}

export interface ExpressWebhookOptions<Req extends NodeWebhookRequest, Res extends NodeWebhookResponse>
  extends WebhookHandlerOptions {
  /**
   * Called with the verified event. Answer through `res`, or answer nothing for a `204`. An error it throws goes
   * to `next` (Express answers 500) and Opus retries the delivery.
   */
  onEvent(event: WebhookEvent, req: Req, res: Res): void | Promise<void>;
}

/** Reads a Node request's stream with a running byte count; past the cap it keeps nothing and rejects at once. */
function readStream(req: NodeWebhookRequest): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    let chunks: Uint8Array[] = [];
    let size = 0;
    const encoder = new TextEncoder();
    req.on?.("data", (chunk) => {
      if (size > MAX_WEBHOOK_BODY_BYTES) return; // Already refused; the rest is dropped as it arrives.
      const bytes = typeof chunk === "string" ? encoder.encode(chunk) : (chunk as Uint8Array);
      size += bytes.length;
      if (size > MAX_WEBHOOK_BODY_BYTES) {
        chunks = [];
        reject(new BodyTooLarge());
      } else {
        chunks.push(bytes);
      }
    });
    req.on?.("error", (error) => reject(error));
    req.on?.("end", () => {
      if (size <= MAX_WEBHOOK_BODY_BYTES) resolve(joinChunks(chunks, size));
    });
  });
}

function byteLength(body: string | Uint8Array): number {
  return typeof body === "string" ? new TextEncoder().encode(body).length : body.length;
}

/**
 * The raw body of a Node request: what a raw body parser left in `req.body` (a Buffer or a string), or the
 * stream itself when no parser ran. A body already parsed into an object cannot be verified.
 */
async function rawBodyOf(req: NodeWebhookRequest): Promise<RawBody> {
  const body = req.body;
  if (typeof body === "string" || body instanceof Uint8Array) {
    // A raw body parser has its own limit; this one holds whatever that was set to.
    if (body.length > MAX_WEBHOOK_BODY_BYTES || byteLength(body) > MAX_WEBHOOK_BODY_BYTES) throw new BodyTooLarge();
    return body;
  }
  if (body === undefined && typeof req.on === "function") {
    if (declaresTooLarge(headerValue(req.headers, "content-length"))) throw new BodyTooLarge();
    return readStream(req);
  }
  throw new OpusError({
    message:
      "The webhook body was parsed before it could be verified. Mount the Opus handler before express.json(), " +
      'or give its route express.raw({ type: "application/json" }).',
  });
}

function answer(res: NodeWebhookResponse, status: number, body?: string): void {
  res.statusCode = status;
  if (body !== undefined) res.setHeader("content-type", "application/json");
  res.end(body);
}

/**
 * An Express middleware (also a plain `http.createServer` listener). The signature covers the raw bytes, so the
 * route must not be parsed by `express.json()` first: mount it before that middleware and the handler reads the
 * stream itself, or give the route `express.raw({ type: "application/json" })`. It answers 413 to a body past
 * `MAX_WEBHOOK_BODY_BYTES`, 400 to a request that does not verify, and hands the typed event to `onEvent`.
 */
export function expressWebhookHandler<
  Req extends NodeWebhookRequest = NodeWebhookRequest,
  Res extends NodeWebhookResponse = NodeWebhookResponse,
>(options: ExpressWebhookOptions<Req, Res>): (req: Req, res: Res, next?: (error?: unknown) => void) => Promise<void> {
  return async (req, res, next) => {
    try {
      const secret = secretsOf(options);
      let event: WebhookEvent;
      try {
        const headers: HeadersInput = req.headers;
        event = await unwrapWebhook(await rawBodyOf(req), headers, secret, {
          toleranceSeconds: options.toleranceSeconds,
        });
      } catch (error) {
        if (error instanceof BodyTooLarge) return answer(res, 413, TOO_LARGE);
        if (error instanceof WebhookVerificationError) return answer(res, 400, errorBody(error));
        throw error;
      }
      await options.onEvent(event, req, res);
      if (!res.headersSent) answer(res, 204);
    } catch (error) {
      if (!next) throw error;
      next(error);
    }
  };
}
