import { createHmac } from "node:crypto";
import { EventEmitter } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";

import {
  EVENT_TYPES,
  expressWebhookHandler,
  isKnownEventType,
  MAX_WEBHOOK_BODY_BYTES,
  OpusError,
  unwrapWebhook,
  verifyWebhook,
  webhookRouteHandler,
  WebhookVerificationError,
  type Conversation,
  type EventOf,
  type Message,
  type NodeWebhookRequest,
  type NodeWebhookResponse,
  type WebhookEvent,
} from "../src/index.js";
import { client, mockFetch } from "./helpers.js";

interface Vector {
  name: string;
  secrets: string[];
  headers: Record<string, string>;
  body: string;
  now: number;
  valid: boolean;
}

// Shared with the Python SDK; the cases are those of the Go tests in services/api/internal/webhook. The file is
// testdata/ of the public repository, or sdks/testdata/ of Opus's main repository.
const vectorsFile = ["../testdata/webhook-vectors.json", "../../testdata/webhook-vectors.json"]
  .map((path) => fileURLToPath(new URL(path, import.meta.url)))
  .find((path) => existsSync(path));
if (!vectorsFile) throw new Error("testdata/webhook-vectors.json not found");
const vectors = JSON.parse(readFileSync(vectorsFile, "utf8")) as { tolerance_seconds: number; cases: Vector[] };

const SECRET = "whsec_0123456789abcdefghijABCDEFGHIJ01";
const OLD_SECRET = "whsec_abcdefghijABCDEFGHIJ0123456789ab";
const NOW = 1794556800;
const at = (seconds: number) => ({ now: seconds * 1000 });

const PING = JSON.stringify({
  id: "evt_hny6ppjf7s6js6rt1yf8tz3bb8",
  object: "event",
  type: "test.ping",
  created_at: "2026-11-13T08:00:00Z",
  api_version: "2026-12-01",
  livemode: true,
  workspace_id: null,
  data: { object: { object: "ping", message: "Сайн байна уу", livemode: true } },
});

/** Signs like job.sign in Go: both schemes, one signature per secret. */
function deliveryHeaders(body: string, secrets: string[], timestamp = NOW, id = "evt_hny6ppjf7s6js6rt1yf8tz3bb8") {
  const opus = secrets.map((s) => `v1=${createHmac("sha256", s).update(`${timestamp}.${body}`).digest("hex")}`);
  const standard = secrets.map((s) => {
    const key = Buffer.from(s.slice("whsec_".length), "base64");
    return `v1,${createHmac("sha256", key).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
  });
  return {
    "content-type": "application/json",
    "opus-signature": `t=${timestamp},${opus.join(",")}`,
    "webhook-id": id,
    "webhook-timestamp": String(timestamp),
    "webhook-signature": standard.join(" "),
  };
}

describe("signature vectors of the API", () => {
  it.each(vectors.cases)("$name", async (vector) => {
    const options = { ...at(vector.now), toleranceSeconds: vectors.tolerance_seconds };
    const forms = [vector.headers, new Headers(vector.headers)];
    for (const headers of forms) {
      const result = verifyWebhook(vector.body, headers, vector.secrets, options);
      if (vector.valid) await expect(result).resolves.toBeUndefined();
      else await expect(result).rejects.toThrow(WebhookVerificationError);
    }
  });

  it("has cases of both outcomes for both schemes", () => {
    for (const prefix of ["opus:", "standard:"]) {
      const cases = vectors.cases.filter((c) => c.name.startsWith(prefix));
      expect(cases.some((c) => c.valid)).toBe(true);
      expect(cases.some((c) => !c.valid)).toBe(true);
    }
  });
});

describe("secret rotation", () => {
  it("accepts a delivery signed with either secret when given both", async () => {
    const bySuccessor = deliveryHeaders(PING, [SECRET]);
    const byBoth = deliveryHeaders(PING, [SECRET, OLD_SECRET]);
    const byReplaced = deliveryHeaders(PING, [OLD_SECRET]);
    for (const headers of [bySuccessor, byBoth, byReplaced]) {
      await expect(verifyWebhook(PING, headers, [SECRET, OLD_SECRET], at(NOW))).resolves.toBeUndefined();
    }
    await expect(verifyWebhook(PING, byBoth, OLD_SECRET, at(NOW))).resolves.toBeUndefined();
    await expect(verifyWebhook(PING, byReplaced, [SECRET], at(NOW))).rejects.toThrow(/No signature matches/);
  });

  it("verifies each scheme on its own", async () => {
    const all = deliveryHeaders(PING, [SECRET]);
    const { "opus-signature": opus, ...standardOnly } = all;
    await expect(verifyWebhook(PING, standardOnly, SECRET, at(NOW))).resolves.toBeUndefined();
    await expect(verifyWebhook(PING, { "opus-signature": opus }, SECRET, at(NOW))).resolves.toBeUndefined();
    await expect(verifyWebhook(PING + " ", standardOnly, SECRET, at(NOW))).rejects.toThrow(/No signature matches/);
    await expect(verifyWebhook(PING, standardOnly, SECRET, at(NOW + 301))).rejects.toThrow(/seconds from now/);
  });

  it("requires a secret", async () => {
    const headers = deliveryHeaders(PING, [SECRET]);
    await expect(verifyWebhook(PING, headers, "", at(NOW))).rejects.toThrow(/secret .* is required/);
    await expect(verifyWebhook(PING, headers, [], at(NOW))).rejects.toThrow(/secret .* is required/);
  });

  it("reads several default secrets from the client option and from OPUS_WEBHOOK_SECRET", async () => {
    const { fetch } = mockFetch();
    const headers = deliveryHeaders(PING, [OLD_SECRET]);
    const withOption = client(fetch, { webhookSecret: [SECRET, OLD_SECRET] });
    await expect(withOption.webhooks.verify(PING, headers, undefined, at(NOW))).resolves.toBeUndefined();

    vi.stubEnv("OPUS_WEBHOOK_SECRET", `${SECRET}, ${OLD_SECRET}`);
    const fromEnv = client(fetch);
    expect((await fromEnv.webhooks.unwrap(PING, headers, undefined, at(NOW))).type).toBe("test.ping");
    vi.unstubAllEnvs();
  });
});

/** A handler as a user writes it: each branch sees the `data` of its event type. */
function summarise(event: WebhookEvent): string {
  switch (event.type) {
    case "test.ping":
      expectTypeOf(event.data.object.message).toEqualTypeOf<string>();
      return `ping: ${event.data.object.message}`;
    case "message.received":
    case "message.sent":
      expectTypeOf(event.data.object).toExtend<Message>();
      expectTypeOf(event.data.object.text).toEqualTypeOf<Message["text"]>();
      expectTypeOf(event.data.conversation).toEqualTypeOf<Conversation>();
      return `message ${event.data.object.id} in ${event.data.conversation.id}`;
    case "account.rate_limited":
      expectTypeOf(event.data.retry_after).toEqualTypeOf<number | null>();
      return `account ${event.data.object.id}`;
    case "webhook_endpoint.disabled":
      expectTypeOf(event.data.object.disabled_reason).toExtend<string | null>();
      return `endpoint ${event.data.object.id}`;
    default:
      // Also where an event type newer than the SDK arrives.
      return `ignored ${(event as { type: string }).type}`;
  }
}

describe("typed events", () => {
  it("narrows the event by its type", async () => {
    const event = await unwrapWebhook(PING, deliveryHeaders(PING, [SECRET]), SECRET, at(NOW));
    expectTypeOf(event).toEqualTypeOf<WebhookEvent>();
    expect(summarise(event)).toBe("ping: Сайн байна уу");
    expectTypeOf<EventOf<"message.sent">["data"]["conversation"]>().toEqualTypeOf<Conversation>();
    expectTypeOf<WebhookEvent["type"]>().toEqualTypeOf<(typeof EVENT_TYPES)[number]>();
  });

  it("returns an event of a type it does not know as it came", async () => {
    const body = JSON.stringify({ ...JSON.parse(PING), type: "conversation.blocked", data: { object: { object: "x" } } });
    const event = await unwrapWebhook(body, deliveryHeaders(body, [SECRET]), SECRET, at(NOW));
    const type: string = event.type;
    expect(type).toBe("conversation.blocked");
    expect(isKnownEventType(type)).toBe(false);
    expect(summarise(event)).toBe("ignored conversation.blocked");
    expect(isKnownEventType("message.received")).toBe(true);
    expect(JSON.parse(body)).toEqual(event);
  });

  it("rejects a signed body that is not an event", async () => {
    for (const body of ["[1]", '"text"', '{"type":"test.ping"}', "not json"]) {
      await expect(unwrapWebhook(body, deliveryHeaders(body, [SECRET]), SECRET, at(NOW))).rejects.toThrow(
        WebhookVerificationError,
      );
    }
  });

  it("lists the event types of the API description", () => {
    expect(EVENT_TYPES).toContain("message.received");
    expect(EVENT_TYPES).toContain("test.ping");
    expect(EVENT_TYPES).toContain("webhook_endpoint.disabled");
    expect(new Set(EVENT_TYPES).size).toBe(EVENT_TYPES.length);
  });
});

function post(body: string, headers: Record<string, string>): Request {
  return new Request("https://example.com/hooks/opus", { method: "POST", headers, body });
}

describe("webhookRouteHandler (Next.js and other fetch-style handlers)", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it("hands the typed event to the handler and answers 204", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const seen: WebhookEvent[] = [];
    const handler = webhookRouteHandler({ secret: [SECRET, OLD_SECRET], onEvent: (event) => void seen.push(event) });
    const response = await handler(post(PING, deliveryHeaders(PING, [OLD_SECRET])));
    expect(response.status).toBe(204);
    expect(seen.map((event) => event.id)).toEqual(["evt_hny6ppjf7s6js6rt1yf8tz3bb8"]);
  });

  it("answers 400 to a bad signature without calling the handler", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const onEvent = vi.fn();
    const handler = webhookRouteHandler({ secret: SECRET, onEvent });
    const tampered = await handler(post(PING.replace("ping", "pong"), deliveryHeaders(PING, [SECRET])));
    const unsigned = await handler(post(PING, {}));
    const stale = await handler(post(PING, deliveryHeaders(PING, [SECRET], NOW - 301)));
    expect([tampered.status, unsigned.status, stale.status]).toEqual([400, 400, 400]);
    expect(await tampered.json()).toEqual({ error: expect.stringMatching(/No signature matches/) });
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("answers 413 to an oversized body, by its content-length or by the bytes read, before verifying", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const onEvent = vi.fn();
    const handler = webhookRouteHandler({ secret: SECRET, onEvent });
    const headers = deliveryHeaders(PING, [SECRET]);

    // Announced: refused on the header alone, the body is never read.
    let pulled = 0;
    const unread = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(new Uint8Array(1024));
      },
    });
    const announced = new Request("https://example.com/hooks/opus", {
      method: "POST",
      headers: { ...headers, "content-length": String(MAX_WEBHOOK_BODY_BYTES + 1) },
      body: unread,
      duplex: "half",
    } as RequestInit);
    const byHeader = await handler(announced);
    expect(byHeader.status).toBe(413);
    expect(await byHeader.json()).toEqual({ error: "body too large" });
    expect(pulled).toBeLessThanOrEqual(1);

    // Not announced (chunked): refused once the running count passes the cap, and the stream is cancelled.
    let sent = 0;
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1 << 20;
        controller.enqueue(new Uint8Array(1 << 20));
      },
      cancel() {
        cancelled = true;
      },
    });
    const chunked = new Request("https://example.com/hooks/opus", {
      method: "POST",
      headers,
      body: endless,
      duplex: "half",
    } as RequestInit);
    expect(chunked.headers.get("content-length")).toBeNull();
    const byCount = await handler(chunked);
    expect(byCount.status).toBe(413);
    expect(cancelled).toBe(true);
    expect(sent).toBeLessThanOrEqual(MAX_WEBHOOK_BODY_BYTES + (2 << 20));

    // A lying content-length does not get a large body through.
    const understated = new Request("https://example.com/hooks/opus", {
      method: "POST",
      headers: { ...headers, "content-length": "10" },
      body: new ReadableStream<Uint8Array>({
        pull(controller) {
          controller.enqueue(new Uint8Array(1 << 20));
        },
      }),
      duplex: "half",
    } as RequestInit);
    expect((await handler(understated)).status).toBe(413);
    expect(onEvent).not.toHaveBeenCalled();
  });

  it("accepts a body of exactly the cap as far as the size goes", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const handler = webhookRouteHandler({ secret: SECRET, onEvent: vi.fn() });
    const body = "x".repeat(MAX_WEBHOOK_BODY_BYTES);
    const response = await handler(post(body, { "opus-signature": "t=1,v1=" + "0".repeat(64) }));
    expect(response.status).toBe(400); // Read in full, then refused for its signature, not its size.
  });

  it("returns the handler's own response, reads the secret from the environment and honours the tolerance", async () => {
    vi.useFakeTimers({ now: (NOW + 600) * 1000, toFake: ["Date"] });
    vi.stubEnv("OPUS_WEBHOOK_SECRET", SECRET);
    const handler = webhookRouteHandler({
      toleranceSeconds: 900,
      onEvent: (event, request) => Response.json({ type: event.type, path: new URL(request.url).pathname }, { status: 202 }),
    });
    const response = await handler(post(PING, deliveryHeaders(PING, [SECRET])));
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ type: "test.ping", path: "/hooks/opus" });
  });

  it("lets a handler error and a missing secret through, so the delivery is retried", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const failing = webhookRouteHandler({
      secret: SECRET,
      onEvent: () => {
        throw new Error("database down");
      },
    });
    await expect(failing(post(PING, deliveryHeaders(PING, [SECRET])))).rejects.toThrow("database down");
    vi.stubEnv("OPUS_WEBHOOK_SECRET", "");
    const noSecret = webhookRouteHandler({ onEvent: () => undefined });
    await expect(noSecret(post(PING, deliveryHeaders(PING, [SECRET])))).rejects.toThrow(OpusError);
  });
});

class FakeResponse implements NodeWebhookResponse {
  statusCode = 200;
  headersSent = false;
  headers: Record<string, string> = {};
  body: string | undefined;
  setHeader(name: string, value: string): void {
    this.headers[name] = value;
  }
  end(body?: string): void {
    this.body = body;
    this.headersSent = true;
  }
}

/** A request as Node gives it when no body parser ran: the body arrives as stream chunks. */
function streamRequest(body: string | Uint8Array, headers: Record<string, string>, chunkSize = 16) {
  const req = Object.assign(new EventEmitter(), { headers, body: undefined as unknown });
  const bytes = typeof body === "string" ? Buffer.from(body) : body;
  queueMicrotask(() => {
    for (let i = 0; i < bytes.length; i += chunkSize) req.emit("data", bytes.subarray(i, i + chunkSize));
    req.emit("end");
  });
  return req;
}

describe("expressWebhookHandler", () => {
  afterEach(() => vi.useRealTimers());

  it("verifies a body left raw by express.raw() and answers 204", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const seen: string[] = [];
    const handler = expressWebhookHandler({ secret: SECRET, onEvent: (event) => void seen.push(event.type) });
    for (const body of [Buffer.from(PING), PING]) {
      const res = new FakeResponse();
      await handler({ headers: deliveryHeaders(PING, [SECRET]), body }, res);
      expect(res.statusCode).toBe(204);
    }
    expect(seen).toEqual(["test.ping", "test.ping"]);
  });

  it("reads the stream itself when no body parser ran", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const onEvent = vi.fn();
    const handler = expressWebhookHandler({ secret: SECRET, onEvent });
    const res = new FakeResponse();
    await handler(streamRequest(PING, deliveryHeaders(PING, [SECRET]), 7), res);
    expect(res.statusCode).toBe(204);
    expect(onEvent).toHaveBeenCalledOnce();
  });

  it("answers 400 to a bad signature and 413 to an oversized stream", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const onEvent = vi.fn();
    const next = vi.fn();
    const handler = expressWebhookHandler({ secret: SECRET, onEvent });
    const bad = new FakeResponse();
    await handler({ headers: deliveryHeaders(PING, ["whsec_other"]), body: Buffer.from(PING) }, bad, next);
    expect(bad.statusCode).toBe(400);
    expect(bad.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(bad.body ?? "")).toEqual({ error: expect.stringMatching(/No signature matches/) });

    const big = new Uint8Array(MAX_WEBHOOK_BODY_BYTES + 1);
    const signed = deliveryHeaders(PING, [SECRET]);
    // Without a content-length: counted as the stream arrives.
    const large = new FakeResponse();
    await handler(streamRequest(big, signed, 1 << 20), large, next);
    expect(large.statusCode).toBe(413);
    // With one: refused before the stream is read.
    const announced = new FakeResponse();
    const idle = Object.assign(new EventEmitter(), {
      headers: { ...signed, "content-length": String(big.length) },
      body: undefined as unknown,
    });
    await handler(idle, announced, next);
    expect(announced.statusCode).toBe(413);
    expect(idle.listenerCount("data")).toBe(0);
    // Left raw by a body parser with a larger limit.
    const parsed = new FakeResponse();
    await handler({ headers: signed, body: Buffer.from(big) }, parsed, next);
    expect(parsed.statusCode).toBe(413);
    expect(JSON.parse(parsed.body ?? "")).toEqual({ error: "body too large" });
    expect(onEvent).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });

  it("passes a body parsed by express.json() and a handler error to next", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const next = vi.fn();
    const parsed = expressWebhookHandler({ secret: SECRET, onEvent: vi.fn() });
    const res = new FakeResponse();
    await parsed({ headers: deliveryHeaders(PING, [SECRET]), body: JSON.parse(PING) }, res, next);
    expect(next).toHaveBeenCalledOnce();
    expect(String(next.mock.calls[0]?.[0])).toMatch(/express\.raw/);
    expect(res.headersSent).toBe(false);

    const failing = expressWebhookHandler({
      secret: SECRET,
      onEvent: () => {
        throw new Error("database down");
      },
    });
    await failing({ headers: deliveryHeaders(PING, [SECRET]), body: PING }, new FakeResponse(), next);
    expect(String(next.mock.calls[1]?.[0])).toMatch(/database down/);
    await expect(failing({ headers: deliveryHeaders(PING, [SECRET]), body: PING }, new FakeResponse())).rejects.toThrow(
      "database down",
    );
  });

  it("takes the request and response of node:http, which those of Express extend", () => {
    expectTypeOf<IncomingMessage & { body?: unknown }>().toExtend<NodeWebhookRequest>();
    expectTypeOf<ServerResponse>().toExtend<NodeWebhookResponse>();
  });

  it("leaves the response alone when the handler answered", async () => {
    vi.useFakeTimers({ now: NOW * 1000, toFake: ["Date"] });
    const handler = expressWebhookHandler<{ headers: Record<string, string>; body: unknown }, FakeResponse>({
      secret: SECRET,
      onEvent: (_event, _req, res) => {
        res.statusCode = 202;
        res.end("queued");
      },
    });
    const res = new FakeResponse();
    await handler({ headers: deliveryHeaders(PING, [SECRET]), body: PING }, res);
    expect([res.statusCode, res.body]).toEqual([202, "queued"]);
  });
});
