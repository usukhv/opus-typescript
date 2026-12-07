import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NotFoundError, OpusError, OpusWaitTimeoutError, type Message } from "../src/index.js";
import { client, json, mockFetch } from "./helpers.js";

const message = (status: string, extra: Record<string, unknown> = {}) => ({
  id: "msg_1",
  object: "message",
  conversation_id: "conv_1",
  status,
  last_error: null,
  ...extra,
});
const sms = (status: string) => ({ id: "sms_1", object: "sms_message", status, last_error: null });
const post = (status: string) => ({ id: "post_1", object: "post", status, last_error: null });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  vi.setSystemTime(Date.parse("2026-11-13T08:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

/** Runs a call to completion under fake timers and returns its outcome. */
async function settle<T>(promise: PromiseLike<T>): Promise<{ value?: T; error?: unknown }> {
  const outcome = Promise.resolve(promise).then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await vi.runAllTimersAsync();
  return outcome;
}

function gaps(calls: { at: number }[]): number[] {
  return calls.slice(1).map((call, i) => call.at - calls[i]!.at);
}

describe("messages.send (202)", () => {
  it("resolves with the queued message of the 202 and sends no wait by default", async () => {
    const { calls, fetch } = mockFetch(json(message("queued"), 202));
    const { data, response } = await client(fetch).messages.send("conv_1", { text: "hi" }).withResponse();
    expect(response.status).toBe(202);
    expect(data.status).toBe("queued");
    expect(calls[0]!.url.search).toBe("");
  });

  it("sends wait in the query, not in the body", async () => {
    const { calls, fetch } = mockFetch(json(message("sent"), 202));
    const sent = await client(fetch).messages.send("conv_1", { text: "hi", human_agent: true, wait: 10 });
    expect(sent.status).toBe("sent");
    expect(calls[0]!.url.search).toBe("?wait=10");
    expect(JSON.parse(calls[0]!.body!)).toEqual({ text: "hi", human_agent: true });
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{32,36}$/);
  });
});

describe("messages.waitFor", () => {
  it("polls GET /messages/{id} with a growing interval until a final status", async () => {
    const { calls, fetch } = mockFetch(json(message("queued")), json(message("queued")), json(message("sent")));
    const { value } = await settle(client(fetch).messages.waitFor("msg_1"));
    expect(value?.status).toBe("sent");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual(Array(3).fill("GET /v1/messages/msg_1"));
    expect(gaps(calls)).toEqual([1000, 1500]);
  });

  it("returns a failed message instead of throwing", async () => {
    const failed = message("failed", { last_error: { code: "outside_window", message: "closed" } });
    const { fetch } = mockFetch(json(failed));
    const { value } = await settle(client(fetch).messages.waitFor("msg_1"));
    expect(value?.status).toBe("failed");
    expect(value?.last_error?.code).toBe("outside_window");
  });

  it("keeps polling on a status it does not know and gives up with OpusWaitTimeoutError", async () => {
    const { calls, fetch } = mockFetch(json(message("sending")));
    const { error } = await settle(client(fetch).messages.waitFor("msg_1", { timeout: 4000, pollInterval: 1000 }));
    expect(error).toBeInstanceOf(OpusWaitTimeoutError);
    expect(error).toBeInstanceOf(OpusError);
    const timedOut = error as OpusWaitTimeoutError<Message>;
    expect(timedOut.resource.status).toBe("sending");
    expect(timedOut.message).toContain("msg_1");
    // Polls at 0, 1000, 2500 and once more at the 4000 ms deadline.
    expect(gaps(calls)).toEqual([1000, 1500, 1500]);
  });

  it("honours a custom until", async () => {
    const { calls, fetch } = mockFetch(json(message("sent")), json(message("delivered")));
    const until = (m: Message) => m.status === "delivered" || m.status === "failed";
    const { value } = await settle(client(fetch).messages.waitFor("msg_1", { until }));
    expect(value?.status).toBe("delivered");
    expect(calls).toHaveLength(2);
  });

  it("stops when the signal aborts, during a sleep or before the first request", async () => {
    const controller = new AbortController();
    const { calls, fetch } = mockFetch(json(message("queued")));
    const pending = client(fetch)
      .messages.waitFor("msg_1", { signal: controller.signal, pollInterval: 5000 })
      .then(
        () => undefined,
        (error: unknown) => error,
      );
    await vi.advanceTimersByTimeAsync(100);
    controller.abort(new Error("stop"));
    expect(((await pending) as Error).message).toBe("stop");
    expect(calls).toHaveLength(1);

    const again = await settle(client(fetch).messages.waitFor("msg_1", { signal: controller.signal }));
    expect((again.error as Error).message).toBe("stop");
    expect(calls).toHaveLength(1);
  });

  it("throws the API error of a poll", async () => {
    const { fetch } = mockFetch(json(message("queued")), new Response("{}", { status: 404 }));
    const { error } = await settle(client(fetch, { maxRetries: 0 }).messages.waitFor("msg_1"));
    expect(error).toBeInstanceOf(NotFoundError);
  });

  it("rejects a negative timeout", async () => {
    const { fetch } = mockFetch(json(message("queued")));
    await expect(client(fetch).messages.waitFor("msg_1", { timeout: -1 })).rejects.toThrow(/timeout/);
  });
});

describe("messages.sendAndWait", () => {
  it("asks the server to wait and returns at once when the answer is final", async () => {
    const { calls, fetch } = mockFetch(json(message("sent"), 202));
    const { value } = await settle(client(fetch).messages.sendAndWait("conv_1", { text: "hi" }));
    expect(value?.status).toBe("sent");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url.search).toBe("?wait=30");
  });

  it("polls after a 202 that is still queued, sending the message once", async () => {
    const { calls, fetch } = mockFetch(json(message("queued"), 202), json(message("queued")), json(message("sent")));
    const { value } = await settle(
      client(fetch).messages.sendAndWait("conv_1", { text: "hi" }, {}, { idempotencyKey: "order-7" }),
    );
    expect(value?.status).toBe("sent");
    expect(calls.map((c) => c.method)).toEqual(["POST", "GET", "GET"]);
    expect(calls[0]!.headers.get("idempotency-key")).toBe("order-7");
    expect(calls[1]!.url.pathname).toBe("/v1/messages/msg_1");
  });

  it("keeps the server wait inside the wait timeout and the attempt timeout, and keeps an explicit wait", async () => {
    const { calls, fetch } = mockFetch(json(message("sent"), 202));
    const opus = client(fetch);
    await settle(opus.messages.sendAndWait("conv_1", { text: "hi" }, { timeout: 8000 }));
    await settle(opus.messages.sendAndWait("conv_1", { text: "hi" }, {}, { timeout: 20_000 }));
    await settle(opus.messages.sendAndWait("conv_1", { text: "hi", wait: 3 }));
    await settle(opus.messages.sendAndWait("conv_1", { text: "hi" }, { timeout: 500 }));
    expect(calls.map((c) => c.url.search)).toEqual(["?wait=8", "?wait=10", "?wait=3", "?wait=0"]);
  });

  it("times out with the message as last seen", async () => {
    const { fetch } = mockFetch(json(message("queued"), 202));
    const { error } = await settle(client(fetch).messages.sendAndWait("conv_1", { text: "hi" }, { timeout: 3000 }));
    expect(error).toBeInstanceOf(OpusWaitTimeoutError);
    expect((error as OpusWaitTimeoutError<Message>).resource.id).toBe("msg_1");
  });
});

describe("sms and posts", () => {
  it("resolves sms.messages.send with the queued message of the 202", async () => {
    const { calls, fetch } = mockFetch(json(sms("queued"), 202));
    const params = { to: "+97699112233", text: "Your code is 4821", category: "otp" } as const;
    const { data, response } = await client(fetch).sms.messages.send(params).withResponse();
    expect(response.status).toBe(202);
    expect(data.status).toBe("queued");
    expect(calls[0]!.url.search).toBe("");
  });

  it("sends an SMS once and polls it until it is handed to the operator", async () => {
    const { calls, fetch } = mockFetch(json(sms("queued"), 202), json(sms("queued")), json(sms("sent")));
    const params = { to: "+97699112233", text: "Your code is 4821", category: "otp" } as const;
    const { value } = await settle(client(fetch).sms.messages.sendAndWait(params));
    expect(value?.status).toBe("sent");
    expect(calls.map((c) => `${c.method} ${c.url.pathname}`)).toEqual([
      "POST /v1/sms/messages",
      "GET /v1/sms/messages/sms_1",
      "GET /v1/sms/messages/sms_1",
    ]);
  });

  it("waits for the delivery report with until, and times out on a queued SMS", async () => {
    const delivered = mockFetch(json(sms("sent")), json(sms("delivered")));
    const first = await settle(
      client(delivered.fetch).sms.messages.waitFor("sms_1", { until: (m) => m.status === "delivered" }),
    );
    expect(first.value?.status).toBe("delivered");

    const queued = mockFetch(json(sms("queued")));
    const second = await settle(client(queued.fetch).sms.messages.waitFor("sms_1", { timeout: 2000 }));
    expect(second.error).toBeInstanceOf(OpusWaitTimeoutError);
  });

  it("polls a post through scheduled and publishing to published", async () => {
    const { calls, fetch } = mockFetch(json(post("publishing")), json(post("published")));
    const { value } = await settle(client(fetch).posts.waitFor("post_1", {}, post("scheduled") as never));
    expect(value?.status).toBe("published");
    // The known post replaces the first request.
    expect(calls).toHaveLength(2);
    expect(calls[0]!.url.pathname).toBe("/v1/posts/post_1");
  });

  it("returns a failed post instead of throwing", async () => {
    const { fetch } = mockFetch(json(post("failed")));
    const { value } = await settle(client(fetch).posts.waitFor("post_1"));
    expect(value?.status).toBe("failed");
  });
});
