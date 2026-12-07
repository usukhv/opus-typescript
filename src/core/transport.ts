import { errorFromResponse, OpusConnectionError, OpusError, OpusTimeoutError } from "../errors.js";
import { SDK_VERSION } from "../version.js";
import { APIPromise, describeResponse, type APIResponse } from "./api-promise.js";
import { Page, PagePromise, type ListEnvelope } from "./pagination.js";
import { retryDelay, sleep } from "./retry.js";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type QueryValue = string | number | boolean | null | undefined | ReadonlyArray<string | number | boolean>;

/** Options of a single call; each overrides the client's setting for that call only. */
export interface RequestOptions {
  /** Milliseconds per attempt before the request is abandoned (and retried). */
  timeout?: number;
  maxRetries?: number;
  /** Your own Idempotency-Key; by default the SDK makes one per call and reuses it on every retry. */
  idempotencyKey?: string;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export interface APIRequest {
  method: HttpMethod;
  /** Path under the base URL, starting with a slash. */
  path: string;
  query?: Record<string, QueryValue> | undefined;
  body?: unknown;
  /** True when the operation honours Idempotency-Key, so the SDK sends one and may retry the write. */
  idempotencyKey?: boolean;
  options?: RequestOptions | undefined;
}

export interface TransportConfig {
  apiKey: string;
  baseURL: string;
  apiVersion: string;
  timeout: number;
  maxRetries: number;
  fetch: typeof fetch;
  defaultHeaders: Record<string, string>;
}

interface Attempt {
  response: Response;
  text: string;
}

function randomId(): string {
  const webCrypto = globalThis.crypto;
  if (typeof webCrypto.randomUUID === "function") return webCrypto.randomUUID();
  const bytes = webCrypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function buildURL(baseURL: string, path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(baseURL.replace(/\/+$/, "") + path);
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value === undefined || value === null) continue;
    const values = Array.isArray(value) ? value : [value];
    for (const item of values) url.searchParams.append(name, String(item));
  }
  return url.toString();
}

function parseBody<T>(response: Response, text: string): T {
  if (text === "") return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch (cause) {
    throw new OpusError({
      message: `The API answered ${response.status} with a body that is not JSON.`,
      status: response.status,
      requestId: response.headers.get("x-request-id"),
      headers: response.headers,
      cause,
    });
  }
}

function describe(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

/** Sends requests: headers, timeout, retries with backoff and the Idempotency-Key reused across retries. */
export class Transport {
  readonly config: TransportConfig;

  constructor(config: TransportConfig) {
    this.config = config;
  }

  request<T>(req: APIRequest): APIPromise<T> {
    return new APIPromise(this.execute<T>(req));
  }

  list<T>(req: APIRequest): PagePromise<T> {
    const load = (cursor: string) => this.list<T>({ ...req, query: { ...req.query, cursor } });
    const first = this.execute<ListEnvelope<T>>(req).then((r) => ({ ...r, data: new Page(r.data, load) }));
    return new PagePromise(first);
  }

  private headers(req: APIRequest, idempotencyKey: string | undefined): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: "application/json",
      Authorization: `Bearer ${this.config.apiKey}`,
      "Opus-Version": this.config.apiVersion,
      "Opus-Client": `opus-sdk-ts/${SDK_VERSION}`,
      ...this.config.defaultHeaders,
    };
    if (req.body !== undefined) headers["Content-Type"] = "application/json";
    if (idempotencyKey !== undefined) headers["Idempotency-Key"] = idempotencyKey;
    return { ...headers, ...req.options?.headers };
  }

  private async execute<T>(req: APIRequest): Promise<APIResponse<T>> {
    const options = req.options ?? {};
    const maxRetries = options.maxRetries ?? this.config.maxRetries;
    const timeout = options.timeout ?? this.config.timeout;
    const idempotencyKey = options.idempotencyKey ?? (req.idempotencyKey ? randomId() : undefined);
    const safe = req.method === "GET" || (req.idempotencyKey === true && idempotencyKey !== undefined);
    const url = buildURL(this.config.baseURL, req.path, req.query);
    const init: RequestInit = {
      method: req.method,
      headers: this.headers(req, idempotencyKey),
      body: req.body === undefined ? undefined : JSON.stringify(req.body),
    };
    for (let retries = 0; ; retries++) {
      let error: OpusError;
      try {
        const { response, text } = await this.attempt(url, init, timeout, options.signal);
        if (response.ok) return describeResponse(parseBody<T>(response, text), response);
        error = errorFromResponse(response, text);
      } catch (caught) {
        if (!(caught instanceof OpusConnectionError)) throw caught;
        error = caught;
      }
      const delay = retryDelay(error, retries, maxRetries, safe);
      if (delay === null) throw error;
      await sleep(delay, options.signal);
    }
  }

  /** One attempt, body included, under its own timeout. A caller's abort is rethrown as is. */
  private async attempt(url: string, init: RequestInit, timeout: number, signal?: AbortSignal): Promise<Attempt> {
    if (signal?.aborted) throw signal.reason;
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeout);
    const onAbort = () => controller.abort(signal?.reason);
    signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const response = await this.config.fetch(url, { ...init, signal: controller.signal });
      return { response, text: await response.text() };
    } catch (cause) {
      if (signal?.aborted) throw signal.reason;
      if (timedOut) throw new OpusTimeoutError({ message: `Request timed out after ${timeout} ms.`, cause });
      throw new OpusConnectionError({ message: `Connection error: ${describe(cause)}`, cause });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  }
}
