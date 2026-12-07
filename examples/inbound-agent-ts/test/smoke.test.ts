import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { Opus } from "@opusmn/sdk";
import { createListener } from "../src/app.js";
import type { AgentDecision, AgentInput, ModelFn } from "../src/model.js";
import { chatCompletionsModel } from "../src/openai-compatible.js";
import { simulate } from "../src/simulate.js";

// Offline: the SDK's fetch is a stub that plays the Opus API, the model is a fake, and the webhook is signed here
// with a made-up secret.

const SECRET = "whsec_smoke_test_secret";
const EVENT = readFileSync(new URL("../../testdata/message-received.json", import.meta.url), "utf8");
const CONVERSATION = "conv_06gx78qz55y7fenx2fk23c3g34";
const EVENT_ID = "evt_hny6ppjf7s6js6rt1yf8tz3bb8";

interface Call {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

interface Stage {
  handoff?: "agent" | "human";
  canSend?: boolean;
  sendStatus?: number;
}

const CONTEXT = readFileSync(new URL("../../testdata/conversation-context.json", import.meta.url), "utf8");

interface ContextFixture {
  handoff: { state: string };
  capabilities: { can_send: boolean; reason: string | null; allowed: string[] };
}

/** The context of the event's conversation (examples/testdata), with the handoff state and send rights of the stage. */
function context(stage: Stage): ContextFixture {
  const value = JSON.parse(CONTEXT) as ContextFixture;
  value.handoff.state = stage.handoff ?? "agent";
  if (stage.canSend === false) value.capabilities = { ...value.capabilities, can_send: false, reason: "recipient_blocked", allowed: [] };
  return value;
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeApi(stage: Stage = {}): { opus: Opus; calls: Call[] } {
  const calls: Call[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    calls.push({ method: request.method, path: url.pathname + url.search, headers: request.headers, body: text ? JSON.parse(text) : null });
    if (url.pathname.endsWith("/context")) return reply(200, context(stage));
    if (url.pathname.endsWith("/handoff")) return reply(200, { object: "conversation", id: CONVERSATION });
    if (url.pathname === "/v1/messages" && (stage.sendStatus ?? 202) === 409) {
      return reply(409, { code: "conversation_handed_off", detail: "a person has the conversation", hint: "Suggest a draft instead." });
    }
    if (url.pathname === "/v1/messages") return reply(202, { id: "msg_7m3qk2x9vb4n6p8r1s5t0w2y3z", object: "message", status: "queued" });
    if (url.pathname === "/v1/accounts") return reply(200, { object: "list", data: [{ id: "acct_bnqgmf4f1s58qcx45xqkr7cy20", object: "account" }], has_more: false, next_cursor: null });
    if (url.pathname === "/v1/test_helpers/messages") return reply(202, { object: "simulated_event", kind: "message", status: "queued", account_id: "acct_bnqgmf4f1s58qcx45xqkr7cy20", from: "100000042" });
    return reply(404, { code: "not_found" });
  };
  return { opus: new Opus({ apiKey: "opus_test_smoke", baseURL: "https://api.opus.test/v1", fetch, maxRetries: 0 }), calls };
}

function fakeModel(decision: AgentDecision): ModelFn & { inputs: AgentInput[] } {
  const inputs: AgentInput[] = [];
  return Object.assign(async (input: AgentInput) => {
    inputs.push(input);
    return decision;
  }, { inputs });
}

function signed(body: string, secret = SECRET): Record<string, string> {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { "content-type": "application/json", "opus-signature": `t=${t},v1=${v1}` };
}

let server: Server | undefined;
afterEach(() => server?.close());

async function deliver(options: Parameters<typeof createListener>[0], body = EVENT, secret = SECRET): Promise<number> {
  server = createServer(createListener({ ...options, webhookSecret: SECRET })).listen(0, "127.0.0.1");
  await new Promise((resolve) => server?.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return (await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(body, secret), body })).status;
}

const lines = (calls: Call[]) => calls.map((c) => `${c.method} ${c.path}`);

describe("inbound agent starter", () => {
  it("reads the context, asks the model and replies once per event", async () => {
    const { opus, calls } = fakeApi();
    const model = fakeModel({ type: "reply", text: "It ships today." });
    expect(await deliver({ opus, model })).toBe(204);
    expect(lines(calls)).toEqual([`GET /v1/conversations/${CONVERSATION}/context?messages=20`, "POST /v1/messages"]);
    expect(calls[1]?.body).toEqual({ conversation: CONVERSATION, text: "It ships today." });
    expect(calls[1]?.headers.get("idempotency-key")).toBe(`reply-${EVENT_ID}`);
    expect(model.inputs[0]?.transcript).toEqual([{ role: "customer", text: "Is my order ready?" }]);
    expect(model.inputs[0]?.instructions).toContain("under 4096 characters");
  });

  it("in suggest mode stores the reply as a draft", async () => {
    const { opus, calls } = fakeApi({ handoff: "human" });
    expect(await deliver({ opus, model: fakeModel({ type: "reply", text: "Draft" }), mode: "suggest" })).toBe(204);
    expect(calls[1]?.body).toEqual({ conversation: CONVERSATION, text: "Draft", mode: "suggest" });
  });

  it("hands the conversation to a person when the model asks for one", async () => {
    const { opus, calls } = fakeApi();
    expect(await deliver({ opus, model: fakeModel({ type: "handoff", reason: "asks for a refund" }) })).toBe(204);
    expect(lines(calls)).toEqual([`GET /v1/conversations/${CONVERSATION}/context?messages=20`, `POST /v1/conversations/${CONVERSATION}/handoff`]);
    expect(calls[1]?.body).toEqual({ reason: "asks for a refund" });
    expect(calls[1]?.headers.get("idempotency-key")).toBe(`handoff-${EVENT_ID}`);
  });

  it("stays out of a conversation a person has, or that cannot take text", async () => {
    for (const stage of [{ handoff: "human" as const }, { canSend: false }]) {
      const { opus, calls } = fakeApi(stage);
      const model = fakeModel({ type: "reply", text: "x" });
      expect(await deliver({ opus, model })).toBe(204);
      expect(lines(calls)).toEqual([`GET /v1/conversations/${CONVERSATION}/context?messages=20`]);
      expect(model.inputs).toEqual([]);
      server?.close();
    }
  });

  it("ends the delivery when the API refuses on purpose, without a retry", async () => {
    const { opus } = fakeApi({ sendStatus: 409 });
    expect(await deliver({ opus, model: fakeModel({ type: "reply", text: "x" }) })).toBe(204);
  });

  it("refuses a delivery that does not verify and calls nothing", async () => {
    const { opus, calls } = fakeApi();
    expect(await deliver({ opus, model: fakeModel({ type: "reply", text: "x" }) }, EVENT, "whsec_wrong")).toBe(400);
    expect(calls).toEqual([]);
  });

  it("simulates a message to the test Telegram bot", async () => {
    const { opus, calls } = fakeApi();
    expect(await simulate(opus, "Hello")).toContain("acct_bnqgmf4f1s58qcx45xqkr7cy20");
    expect(lines(calls)).toEqual(["GET /v1/accounts?provider=telegram", "POST /v1/test_helpers/messages"]);
  });
});

describe("OpenAI-compatible model", () => {
  const input: AgentInput = { instructions: "Be brief.", transcript: [{ role: "customer", text: "Hi" }], context: context({}) as never };

  it("decides by the model's tool call", async () => {
    const requests: unknown[] = [];
    const fetch = async (_url: RequestInfo | URL, init?: RequestInit) => {
      requests.push(JSON.parse(String(init?.body)));
      const call = { function: { name: "handoff", arguments: JSON.stringify({ reason: "wants a person" }) } };
      return reply(200, { choices: [{ message: { content: null, tool_calls: [call] } }] });
    };
    const model = chatCompletionsModel({ baseURL: "https://llm.test/v1", apiKey: "sk-test", model: "m", fetch });
    expect(await model(input)).toEqual({ type: "handoff", reason: "wants a person" });
    expect(requests[0]).toMatchObject({ model: "m", tool_choice: "required", messages: [{ role: "system" }, { role: "user", content: "Hi" }] });
  });

  it("hands off after its attempts fail", async () => {
    let attempts = 0;
    const fetch = async () => {
      attempts++;
      return reply(503, {});
    };
    const model = chatCompletionsModel({ baseURL: "https://llm.test/v1", apiKey: "sk-test", model: "m", fetch, backoffMs: 0 });
    expect(await model(input)).toEqual({ type: "handoff", reason: "the assistant is unavailable" });
    expect(attempts).toBe(3);
  });
});
