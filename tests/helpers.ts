import { Opus, type ClientOptions } from "../src/index.js";

export interface RecordedCall {
  url: URL;
  method: string;
  headers: Headers;
  body: string | undefined;
  /** Date.now() when the call was made; with fake timers, the virtual time. */
  at: number;
}

type Reply = Response | Error | ((call: RecordedCall, signal: AbortSignal | undefined) => Promise<Response> | Response);

/** A fetch that records each call and answers with the next reply in order. */
export function mockFetch(...replies: Reply[]) {
  const calls: RecordedCall[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const call: RecordedCall = {
      url: new URL(String(input)),
      method: init?.method ?? "GET",
      headers: new Headers(init?.headers),
      body: typeof init?.body === "string" ? init.body : undefined,
      at: Date.now(),
    };
    calls.push(call);
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (reply === undefined) throw new Error("no reply configured");
    if (reply instanceof Error) throw reply;
    if (typeof reply === "function") return reply(call, init?.signal ?? undefined);
    return reply.clone();
  };
  return { calls, fetch: fetch as typeof globalThis.fetch };
}

export const REQUEST_ID = "req_5hT9kQ2mXw8LrB3nVc7ZdP4s";

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "x-request-id": REQUEST_ID, "opus-version": "2026-12-01", ...headers },
  });
}

/** An error response as the API sends it: every member present, null when it does not apply. */
export function problem(
  status: number,
  code: string,
  extra: Record<string, unknown> = {},
  headers: Record<string, string> = {},
): Response {
  const body = {
    type: `https://docs.opus.mn/errors/${code}`,
    title: code,
    status,
    detail: `detail of ${code}`,
    instance: REQUEST_ID,
    code,
    error_type: "invalid_request",
    request_id: REQUEST_ID,
    retryable: false,
    retry_after: null,
    field: null,
    hint: null,
    details: null,
    platform: null,
    error: `detail of ${code}`,
    ...extra,
  };
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/problem+json", "x-request-id": REQUEST_ID, ...headers },
  });
}

export function client(fetch: typeof globalThis.fetch, options: ClientOptions = {}): Opus {
  return new Opus({ apiKey: "opus_test_key", fetch, ...options });
}

export function list<T>(data: T[], nextCursor: string | null): Record<string, unknown> {
  return { object: "list", data, has_more: nextCursor !== null, next_cursor: nextCursor };
}

/** A fetch reply that never answers until the request is aborted, like a hung connection. */
export function hang(_call: RecordedCall, signal: AbortSignal | undefined): Promise<Response> {
  return new Promise((_, reject) => {
    signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
  });
}
