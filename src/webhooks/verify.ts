import { WebhookVerificationError } from "../errors.js";
import { EVENT_TYPES } from "../generated/operations.js";
import type { KnownEventType, WebhookEvent } from "../types.js";

/** The raw request body, exactly as received. A parsed and re-serialised body does not verify. */
export type RawBody = string | Uint8Array | ArrayBuffer;

/** Request headers as a fetch `Headers` or a plain object (Node's `req.headers`, any case). */
export type HeadersInput = Headers | Record<string, string | string[] | undefined>;

/**
 * The endpoint's signing secret (`whsec_...`), or several: after `webhooks.endpoints.rotateSecret` pass the new
 * and the replaced secret until the overlap ends, and a delivery signed with either one verifies.
 */
export type WebhookSecret = string | readonly string[];

export interface VerifyOptions {
  /** Largest accepted distance in seconds between the signature's timestamp and now, either way. Default 300. */
  toleranceSeconds?: number;
  /** The current time in milliseconds, for tests. */
  now?: number;
}

export const DEFAULT_TOLERANCE_SECONDS = 300;

/** Reads one header, ignoring case, from either header form. */
export function headerValue(headers: HeadersInput, name: string): string | null {
  if (typeof (headers as Headers).get === "function") return (headers as Headers).get(name);
  const wanted = name.toLowerCase();
  for (const [key, value] of Object.entries(headers as Record<string, string | string[] | undefined>)) {
    if (key.toLowerCase() !== wanted || value === undefined) continue;
    return Array.isArray(value) ? (value[0] ?? null) : value;
  }
  return null;
}

/** What a signature scheme needs to check one request. */
export interface SignedRequest {
  body: Uint8Array;
  headers: HeadersInput;
  /** At least one; the request verifies when a signature matches any of them. */
  secrets: readonly string[];
  toleranceSeconds: number;
  nowSeconds: number;
}

/**
 * A way Opus signs webhooks. Opus sends both schemes on every delivery; `verifyWebhook` accepts the request
 * when any scheme whose headers it carries verifies.
 */
export interface SignatureScheme {
  readonly name: string;
  appliesTo(headers: HeadersInput): boolean;
  verify(request: SignedRequest): Promise<void>;
}

type Bytes = Uint8Array<ArrayBuffer>;

const encoder = new TextEncoder();
const SECRET_MARKER = "whsec_";
const NO_MATCH = "No signature matches; check the endpoint secret and that the body is the raw one.";

function fail(message: string): never {
  throw new WebhookVerificationError({ message });
}

function toBytes(body: RawBody): Uint8Array {
  if (typeof body === "string") return encoder.encode(body);
  if (body instanceof Uint8Array) return body;
  if (body instanceof ArrayBuffer) return new Uint8Array(body);
  return fail("Pass the raw request body (a string or bytes), not a parsed object; parsing changes the bytes.");
}

function hexToBytes(hex: string): Bytes {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

/** Strict standard base64 (padded, no whitespace); null when `text` is not that. */
function base64ToBytes(text: string): Bytes | null {
  if (text === "" || text.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(text)) return null;
  try {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function concat(...parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function checkTimestamp(timestamp: string, { nowSeconds, toleranceSeconds }: SignedRequest): void {
  if (Math.abs(nowSeconds - Number(timestamp)) > toleranceSeconds) {
    fail(`The signature timestamp is more than ${toleranceSeconds} seconds from now; the request may be replayed.`);
  }
}

/**
 * True when one of `signatures` is the HMAC-SHA256 of `signed` under one of `keys`. `subtle.verify` compares in
 * constant time, and every pair is checked, so the time taken does not tell which one matched.
 */
async function anyMatch(keys: readonly Bytes[], signatures: readonly Bytes[], signed: Bytes): Promise<boolean> {
  let valid = false;
  for (const raw of keys) {
    const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    for (const signature of signatures) {
      if (await crypto.subtle.verify("HMAC", key, signature, signed)) valid = true;
    }
  }
  return valid;
}

/** Parses `t=<unix seconds>,v1=<hex>`; several v1 values are accepted, any one may match. */
function parseOpusSignature(header: string): { timestamp: string; signatures: string[] } {
  let timestamp: string | null = null;
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const [key, value = ""] = part.trim().split("=", 2);
    if (key === "t" && /^\d+$/.test(value)) timestamp = value;
    else if (key === "v1" && /^[0-9a-f]{64}$/.test(value)) signatures.push(value);
  }
  if (timestamp === null || signatures.length === 0) fail("The Opus-Signature header is malformed.");
  return { timestamp, signatures };
}

/**
 * `Opus-Signature: t=<unix seconds>,v1=<hex>[,v1=<hex>]`: each v1 is the HMAC-SHA256 of `<t>.<raw body>` under
 * an endpoint secret as written. There are two while a rotated secret overlaps with its successor.
 */
export const opusSignatureScheme: SignatureScheme = {
  name: "opus-signature",
  appliesTo: (headers) => headerValue(headers, "opus-signature") !== null,
  async verify(request) {
    const { timestamp, signatures } = parseOpusSignature(headerValue(request.headers, "opus-signature") ?? "");
    checkTimestamp(timestamp, request);
    const keys = request.secrets.map((secret) => encoder.encode(secret));
    const signed = concat(encoder.encode(`${timestamp}.`), request.body);
    if (!(await anyMatch(keys, signatures.map(hexToBytes), signed))) fail(NO_MATCH);
  },
};

/**
 * The signing key of the Standard Webhooks specification: the base64 decoding of the secret after `whsec_`. A
 * secret that is not base64 is used as written, as the API does.
 */
function standardKey(secret: string): Bytes {
  const body = secret.startsWith(SECRET_MARKER) ? secret.slice(SECRET_MARKER.length) : secret;
  return base64ToBytes(body) ?? encoder.encode(secret);
}

function parseStandardSignatures(header: string): Bytes[] {
  const signatures: Bytes[] = [];
  for (const part of header.split(/\s+/)) {
    if (!part.startsWith("v1,")) continue; // Another version: not ours to check.
    const bytes = base64ToBytes(part.slice(3));
    if (bytes !== null) signatures.push(bytes);
  }
  return signatures;
}

/**
 * Standard Webhooks (standardwebhooks.com): `webhook-id`, `webhook-timestamp` (unix seconds) and
 * `webhook-signature: v1,<base64>[ v1,<base64>]`, each the HMAC-SHA256 of `<id>.<timestamp>.<raw body>`.
 */
export const standardWebhooksScheme: SignatureScheme = {
  name: "standard-webhooks",
  appliesTo: (headers) => headerValue(headers, "webhook-signature") !== null,
  async verify(request) {
    const id = headerValue(request.headers, "webhook-id") ?? "";
    const timestamp = headerValue(request.headers, "webhook-timestamp") ?? "";
    if (id === "") fail("The request has a webhook-signature header but no webhook-id.");
    // Only the canonical form of the timestamp is accepted, as in the API.
    if (!/^(0|[1-9]\d*)$/.test(timestamp)) fail("The webhook-timestamp header is missing or malformed.");
    checkTimestamp(timestamp, request);
    const signatures = parseStandardSignatures(headerValue(request.headers, "webhook-signature") ?? "");
    if (signatures.length === 0) fail("The webhook-signature header is malformed.");
    const signed = concat(encoder.encode(`${id}.${timestamp}.`), request.body);
    if (!(await anyMatch(request.secrets.map(standardKey), signatures, signed))) fail(NO_MATCH);
  },
};

export const signatureSchemes: readonly SignatureScheme[] = [opusSignatureScheme, standardWebhooksScheme];

function secretList(secret: WebhookSecret): string[] {
  const given: readonly unknown[] = typeof secret === "string" ? [secret] : Array.isArray(secret) ? secret : [];
  const secrets = given.filter((value): value is string => typeof value === "string" && value !== "");
  if (secrets.length === 0) fail("A webhook secret (whsec_...) is required.");
  return secrets;
}

/**
 * Throws `WebhookVerificationError` unless the request is signed by Opus with `secret` (or one of several) and
 * recent enough. Either signature scheme is enough: `Opus-Signature`, or the Standard Webhooks headers.
 */
export async function verifyWebhook(
  rawBody: RawBody,
  headers: HeadersInput,
  secret: WebhookSecret,
  options: VerifyOptions = {},
): Promise<void> {
  const request: SignedRequest = {
    secrets: secretList(secret),
    body: toBytes(rawBody),
    headers,
    toleranceSeconds: options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS,
    nowSeconds: Math.floor((options.now ?? Date.now()) / 1000),
  };
  const schemes = signatureSchemes.filter((s) => s.appliesTo(headers));
  if (schemes.length === 0) fail("The request has no Opus-Signature or webhook-signature header.");
  let firstError: unknown;
  for (const scheme of schemes) {
    try {
      await scheme.verify(request);
      return;
    } catch (error) {
      firstError ??= error;
    }
  }
  throw firstError;
}

function isEventShaped(value: unknown): value is WebhookEvent {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const event = value as Record<string, unknown>;
  return typeof event.id === "string" && typeof event.type === "string";
}

/**
 * Verifies the request like `verifyWebhook`, then parses and returns the event, typed by its `type`.
 *
 * The API may add event types within a version. Such an event is returned as it came; in a `switch` on
 * `event.type` it reaches the `default` branch, which should ignore it (see `isKnownEventType`).
 */
export async function unwrapWebhook(
  rawBody: RawBody,
  headers: HeadersInput,
  secret: WebhookSecret,
  options: VerifyOptions = {},
): Promise<WebhookEvent> {
  await verifyWebhook(rawBody, headers, secret, options);
  const text = typeof rawBody === "string" ? rawBody : new TextDecoder().decode(toBytes(rawBody));
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (cause) {
    throw new WebhookVerificationError({ message: "The webhook body is not JSON.", cause });
  }
  if (!isEventShaped(parsed)) fail("The webhook body is not an Opus event.");
  return parsed;
}

const KNOWN_EVENT_TYPES: ReadonlySet<string> = new Set(EVENT_TYPES);

/** False for an event type added to the API after this SDK was generated. */
export function isKnownEventType(type: string): type is KnownEventType {
  return KNOWN_EVENT_TYPES.has(type);
}
