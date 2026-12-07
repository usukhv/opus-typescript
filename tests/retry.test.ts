import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  ConflictError,
  InternalServerError,
  OpusConnectionError,
  OpusTimeoutError,
  RateLimitError,
  type OpusError,
} from "../src/index.js";
import { backoffDelay } from "../src/core/retry.js";
import { client, hang, json, mockFetch, problem } from "./helpers.js";

const workspace = { id: "ws_1", object: "workspace" };
const params = { external_id: "customer-42", name: "Blue Sky Cafe" };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(Date.parse("2026-11-13T08:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Runs a call to completion under fake timers and returns its outcome. */
async function settle<T>(promise: PromiseLike<T>): Promise<{ value?: T; error?: OpusError }> {
  const outcome = Promise.resolve(promise).then(
    (value) => ({ value }),
    (error: OpusError) => ({ error }),
  );
  await vi.runAllTimersAsync();
  return outcome;
}

function gaps(calls: { at: number }[]): number[] {
  return calls.slice(1).map((call, i) => call.at - calls[i]!.at);
}

describe("retries", () => {
  it("retries 5xx with exponential backoff and returns the eventual success", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const { calls, fetch } = mockFetch(problem(503, "unavailable"), problem(500, "internal_error"), json(workspace));
    const { value } = await settle(client(fetch).workspaces.retrieve("ws_1"));
    expect(value).toEqual(workspace);
    expect(calls).toHaveLength(3);
    expect(gaps(calls)).toEqual([500, 1000]);
  });

  it("applies up to 25% jitter below the nominal delay and caps the delay", () => {
    expect(backoffDelay(0, () => 0)).toBe(500);
    expect(backoffDelay(0, () => 1)).toBe(375);
    expect(backoffDelay(1, () => 0.5)).toBe(875);
    expect(backoffDelay(10, () => 0)).toBe(8000);
  });

  it("gives up after maxRetries and throws the last error", async () => {
    const { calls, fetch } = mockFetch(problem(503, "unavailable"));
    const { error } = await settle(client(fetch).me.retrieve());
    expect(error).toBeInstanceOf(InternalServerError);
    expect(calls).toHaveLength(3);
  });

  it("honours maxRetries per client and per request", async () => {
    const first = mockFetch(problem(503, "unavailable"));
    await settle(client(first.fetch, { maxRetries: 0 }).me.retrieve());
    expect(first.calls).toHaveLength(1);

    const second = mockFetch(problem(503, "unavailable"));
    await settle(client(second.fetch).me.retrieve({ maxRetries: 4 }));
    expect(second.calls).toHaveLength(5);
  });

  it("waits Retry-After on 429", async () => {
    const { calls, fetch } = mockFetch(
      problem(429, "rate_limited", { retryable: true }, { "retry-after": "7" }),
      json(workspace),
    );
    const { value } = await settle(client(fetch).workspaces.retrieve("ws_1"));
    expect(value).toEqual(workspace);
    expect(gaps(calls)).toEqual([7000]);
  });

  it("prefers retry_after in the body over the header", async () => {
    const { calls, fetch } = mockFetch(
      problem(429, "key_cap_exceeded", { retryable: true, retry_after: 3 }, { "retry-after": "9" }),
      json(workspace),
    );
    await settle(client(fetch).workspaces.retrieve("ws_1"));
    expect(gaps(calls)).toEqual([3000]);
  });

  it("does not wait out a long retry_after, such as a daily cap", async () => {
    const { calls, fetch } = mockFetch(problem(429, "daily_cap_exceeded", { retryable: true, retry_after: 36000 }));
    const { error } = await settle(client(fetch).me.retrieve());
    expect(error).toBeInstanceOf(RateLimitError);
    expect(error?.retryAfter).toBe(36000);
    expect(calls).toHaveLength(1);
  });

  it("retries 409 idempotency_in_progress but not other conflicts", async () => {
    const inProgress = mockFetch(problem(409, "idempotency_in_progress", { retryable: true }), json(workspace, 201));
    const { value } = await settle(client(inProgress.fetch).workspaces.create(params));
    expect(value).toEqual(workspace);
    expect(inProgress.calls).toHaveLength(2);

    const exists = mockFetch(problem(409, "workspace_exists"));
    const { error } = await settle(client(exists.fetch).workspaces.create(params));
    expect(error).toBeInstanceOf(ConflictError);
    expect(exists.calls).toHaveLength(1);
  });

  it("does not retry other 4xx", async () => {
    const { calls, fetch } = mockFetch(problem(400, "invalid_input"));
    await settle(client(fetch).workspaces.create(params));
    expect(calls).toHaveLength(1);
  });

  it("retries 408 and connection errors", async () => {
    const { calls, fetch } = mockFetch(
      problem(408, "request_timeout"),
      new TypeError("fetch failed"),
      json(workspace),
    );
    const { value } = await settle(client(fetch).workspaces.retrieve("ws_1"));
    expect(value).toEqual(workspace);
    expect(calls).toHaveLength(3);
  });

  it("throws OpusConnectionError when the connection keeps failing", async () => {
    const { calls, fetch } = mockFetch(new TypeError("getaddrinfo ENOTFOUND"));
    const { error } = await settle(client(fetch).me.retrieve());
    expect(error).toBeInstanceOf(OpusConnectionError);
    expect(error?.message).toContain("ENOTFOUND");
    expect(calls).toHaveLength(3);
  });

  it("times out each attempt, retries, then throws OpusTimeoutError", async () => {
    const { calls, fetch } = mockFetch(hang);
    const { error } = await settle(client(fetch, { timeout: 1000, maxRetries: 1 }).me.retrieve());
    expect(error).toBeInstanceOf(OpusTimeoutError);
    expect(error).toBeInstanceOf(OpusConnectionError);
    expect(calls).toHaveLength(2);
  });

  it("stops at once when the caller aborts", async () => {
    const controller = new AbortController();
    const { calls, fetch } = mockFetch(hang);
    const pending = settle(client(fetch).me.retrieve({ signal: controller.signal }));
    controller.abort(new Error("stop"));
    const { error } = await pending;
    expect((error as unknown as Error).message).toBe("stop");
    expect(calls).toHaveLength(1);
  });
});

describe("idempotency", () => {
  it("sends one Idempotency-Key per call and reuses it on every retry", async () => {
    const { calls, fetch } = mockFetch(problem(503, "unavailable"), new TypeError("reset"), json(workspace, 201));
    await settle(client(fetch).workspaces.create(params));
    const keys = calls.map((c) => c.headers.get("idempotency-key"));
    expect(keys).toHaveLength(3);
    expect(keys[0]).toMatch(/^[0-9a-f-]{32,36}$/);
    expect(new Set(keys).size).toBe(1);
  });

  it("makes a new key for each call", async () => {
    const { calls, fetch } = mockFetch(json(workspace, 201));
    const opus = client(fetch);
    await settle(opus.workspaces.create(params));
    await settle(opus.workspaces.create(params));
    expect(calls[0]!.headers.get("idempotency-key")).not.toBe(calls[1]!.headers.get("idempotency-key"));
  });

  it("uses the caller's key when given", async () => {
    const { calls, fetch } = mockFetch(json({ id: "key_1", object: "api_key" }));
    await settle(client(fetch).apiKeys.revoke("key_1", { idempotencyKey: "revoke-key_1" }));
    expect(calls[0]!.headers.get("idempotency-key")).toBe("revoke-key_1");
  });

  it("sends no key on reads", async () => {
    const { calls, fetch } = mockFetch(json(workspace));
    await settle(client(fetch).workspaces.retrieve("ws_1"));
    expect(calls[0]!.headers.has("idempotency-key")).toBe(false);
  });

  it("never repeats a write the API does not deduplicate, unless it was refused with 429", async () => {
    const failed = mockFetch(problem(503, "unavailable"));
    const { error } = await settle(client(failed.fetch).apiKeys.create({ scopes: ["read"] }));
    expect(error).toBeInstanceOf(InternalServerError);
    expect(failed.calls).toHaveLength(1);
    expect(failed.calls[0]!.headers.has("idempotency-key")).toBe(false);

    const dropped = mockFetch(new TypeError("socket hang up"));
    await settle(client(dropped.fetch).webhooks.endpoints.create({ url: "https://e.com/h", event_types: ["*"] }));
    expect(dropped.calls).toHaveLength(1);

    const limited = mockFetch(problem(429, "rate_limited", { retryable: true, retry_after: 1 }), json({ id: "key_1" }, 201));
    const { value } = await settle(client(limited.fetch).apiKeys.create({ scopes: ["read"] }));
    expect(value).toEqual({ id: "key_1" });
    expect(limited.calls).toHaveLength(2);
  });
});
