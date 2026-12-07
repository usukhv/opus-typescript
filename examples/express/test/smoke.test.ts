import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { Opus } from "@opusmn/sdk";
import { createApp } from "../src/app.js";
import { REPLY } from "../src/reply.js";
import { simulate } from "../src/simulate.js";

// Offline: the SDK's fetch is a stub that plays the Opus API, and the webhook is signed here with a made-up secret.

const SECRET = "whsec_smoke_test_secret";
const EVENT = readFileSync(new URL("../../testdata/message-received.json", import.meta.url), "utf8");

interface Call {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

function fakeApi(): { opus: Opus; calls: Call[] } {
  const calls: Call[] = [];
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    calls.push({ method: request.method, path: url.pathname + url.search, headers: request.headers, body: text ? JSON.parse(text) : null });
    if (url.pathname === "/v1/messages") return reply(202, { id: "msg_7m3qk2x9vb4n6p8r1s5t0w2y3z", object: "message", status: "queued" });
    if (url.pathname === "/v1/accounts") return reply(200, { object: "list", data: [{ id: "acct_bnqgmf4f1s58qcx45xqkr7cy20", object: "account" }], has_more: false, next_cursor: null });
    if (url.pathname === "/v1/test_helpers/messages") return reply(202, { object: "simulated_event", kind: "message", status: "queued", account_id: "acct_bnqgmf4f1s58qcx45xqkr7cy20", provider_id: "100000042:18", from: "100000042" });
    return reply(404, { code: "not_found" });
  };
  return { opus: new Opus({ apiKey: "opus_test_smoke", baseURL: "https://api.opus.test/v1", fetch, maxRetries: 0 }), calls };
}

function signed(body: string, secret = SECRET): Record<string, string> {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { "content-type": "application/json", "opus-signature": `t=${t},v1=${v1}` };
}

let server: Server | undefined;
afterEach(() => server?.close());

async function start(opus: Opus): Promise<string> {
  server = createApp({ opus, webhookSecret: SECRET }).listen(0, "127.0.0.1");
  await new Promise((resolve) => server?.once("listening", resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

describe("express starter", () => {
  it("answers a signed message.received in its conversation, once per event", async () => {
    const { opus, calls } = fakeApi();
    const base = await start(opus);
    const res = await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(EVENT), body: EVENT });
    expect(res.status).toBe(204);
    const send = calls.find((c) => c.path.startsWith("/v1/messages"));
    expect(send?.method).toBe("POST");
    expect(send?.body).toEqual({ conversation: "conv_06gx78qz55y7fenx2fk23c3g34", text: REPLY });
    expect(send?.headers.get("authorization")).toBe("Bearer opus_test_smoke");
    expect(send?.headers.get("idempotency-key")).toBe("reply-evt_hny6ppjf7s6js6rt1yf8tz3bb8");
  });

  it("refuses a delivery that does not verify and sends nothing", async () => {
    const { opus, calls } = fakeApi();
    const base = await start(opus);
    const res = await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(EVENT, "whsec_wrong"), body: EVENT });
    expect(res.status).toBe(400);
    expect(calls).toEqual([]);
  });

  it("ignores events other than message.received", async () => {
    const { opus, calls } = fakeApi();
    const base = await start(opus);
    const other = JSON.stringify({ ...JSON.parse(EVENT), type: "message.sent" });
    const res = await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(other), body: other });
    expect(res.status).toBe(204);
    expect(calls).toEqual([]);
  });

  it("simulates a message to the test Telegram bot", async () => {
    const { opus, calls } = fakeApi();
    expect(await simulate(opus, "Hello")).toContain("acct_bnqgmf4f1s58qcx45xqkr7cy20");
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["GET /v1/accounts?provider=telegram", "POST /v1/test_helpers/messages"]);
    expect(calls[1]?.body).toEqual({ account_id: "acct_bnqgmf4f1s58qcx45xqkr7cy20", name: "Bold", text: "Hello" });
  });
});
