import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { Opus } from "@opusmn/sdk";
import { createListener, type AppOptions } from "../src/app.js";
import { chatCompletions, type ChatFn, type ChatMessage, type ChatTool } from "../src/chat.js";
import { setUpRule } from "../src/rule.js";
import { Sessions } from "../src/sessions.js";
import { simulate } from "../src/simulate.js";

// Offline: the SDK's fetch is a stub that plays the Opus API (it tells the backend's key from the reply token),
// the model is a script, and the webhooks are signed here with a made-up secret.

const SECRET = "whsec_smoke_test_secret";
const BACKEND_KEY = "opus_test_backend_smoke";
const testdata = (name: string) => readFileSync(new URL(`../../testdata/${name}`, import.meta.url), "utf8");
const json = (name: string) => JSON.parse(testdata(name)) as Record<string, unknown>;
const MATCHED = testdata("automation-matched.json");
const FOLLOW_UP = testdata("message-received.json");
const TOKEN = (json("reply-token.json") as { token: string }).token;
const CONVERSATION = "conv_06gx78qz55y7fenx2fk23c3g34";
const ACCOUNT = "acct_bnqgmf4f1s58qcx45xqkr7cy20";
const RUN = "autrun_06gx78qz55y9n1pvg3m1mteptm";
const RULE = "aut_06gx78qz55y9n1pvg3m1mteptm";
const FOLLOW_UP_EVENT = "evt_hny6ppjf7s6js6rt1yf8tz3bb8";

interface Call {
  method: string;
  path: string;
  auth: string;
  headers: Headers;
  body: unknown;
}

interface Stage {
  handoff?: "agent" | "human";
  wouldRun?: boolean;
  redeemStatus?: number;
  sendStatus?: number;
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeApi(stage: Stage = {}): { opus: Opus; calls: Call[]; clientFor: (token: string) => Opus } {
  const calls: Call[] = [];
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    const auth = (request.headers.get("authorization") ?? "").replace("Bearer ", "");
    calls.push({ method: request.method, path: url.pathname + url.search, auth, headers: request.headers, body: text ? JSON.parse(text) : null });
    const path = url.pathname;
    if (auth !== BACKEND_KEY && auth !== TOKEN) return reply(401, { code: "invalid_api_key" });
    if (path === `/v1/accounts/${ACCOUNT}/automation-settings`) return reply(200, { object: "automation_settings", account_id: ACCOUNT });
    if (path === "/v1/automations") return reply(201, json("automation.json"));
    if (path === `/v1/automations/${RULE}/test`) {
      const test = json("automation-test.json");
      if (stage.wouldRun === false) Object.assign(test, { would_run: false, reason: "no_match", actions: [] });
      return reply(200, test);
    }
    if (path === `/v1/automations/${RULE}/enable`) return reply(200, { ...json("automation.json"), status: "enabled" });
    if (path === `/v1/automation-runs/${RUN}/reply-tokens`) {
      if (stage.redeemStatus === 409) return reply(409, { code: "invalid_transition", detail: "the grant was redeemed" });
      return reply(201, { ...json("reply-token.json"), expires_at: new Date(Date.now() + 600_000).toISOString() });
    }
    if (path === "/v1/me") return reply(200, json("me-reply-token.json"));
    if (path === `/v1/conversations/${CONVERSATION}/context`) {
      const context = json("conversation-context.json") as { handoff: { state: string } };
      context.handoff.state = stage.handoff ?? "agent";
      return reply(200, context);
    }
    if (path === `/v1/conversations/${CONVERSATION}/handoff`) return reply(200, { object: "conversation_handoff" });
    if (path === "/v1/messages" && stage.sendStatus === 409) return reply(409, { code: "conversation_handed_off", detail: "a person has it" });
    if (path === "/v1/messages") return reply(202, { id: `msg_out${calls.length}`, object: "message", status: "queued" });
    if (path === "/v1/accounts") return reply(200, { object: "list", data: [{ id: ACCOUNT, object: "account" }], has_more: false, next_cursor: null });
    if (path.startsWith("/v1/test_helpers/")) {
      return reply(202, { object: "simulated_event", kind: path.endsWith("comments") ? "comment" : "message", status: "queued", account_id: ACCOUNT, from: "100000077" });
    }
    return reply(404, { code: "not_found" });
  };
  const client = (apiKey: string) => new Opus({ apiKey, baseURL: "https://api.opus.test/v1", fetch, maxRetries: 0 });
  return { opus: client(BACKEND_KEY), calls, clientFor: client };
}

type Assistant = Extract<ChatMessage, { role: "assistant" }>;
const toolCall = (name: string, args: Record<string, unknown>, id = name): Assistant => ({
  role: "assistant",
  content: null,
  tool_calls: [{ id, type: "function", function: { name, arguments: JSON.stringify(args) } }],
});
const done: Assistant = { role: "assistant", content: "Answered." };

/** A model that answers with the script, one message per call, and records what it was given. */
function script(...turns: Assistant[]): ChatFn & { seen: { messages: ChatMessage[]; tools: ChatTool[] }[] } {
  const seen: { messages: ChatMessage[]; tools: ChatTool[] }[] = [];
  return Object.assign(
    async (messages: ChatMessage[], tools: ChatTool[]) => {
      seen.push({ messages: [...messages], tools });
      const next = turns.shift();
      if (!next) throw new Error("the script is over");
      return next;
    },
    { seen },
  );
}

function signed(body: string, secret = SECRET): Record<string, string> {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { "content-type": "application/json", "opus-signature": `t=${t},v1=${v1}` };
}

let server: Server | undefined;
afterEach(() => server?.close());

/** Starts the listener once and returns a function that delivers signed bodies to it. */
async function start(options: AppOptions): Promise<(body: string, secret?: string) => Promise<number>> {
  server = createServer(createListener({ ...options, webhookSecret: SECRET })).listen(0, "127.0.0.1");
  await new Promise((resolve) => server?.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return async (body, secret = SECRET) => (await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(body, secret), body })).status;
}

const lines = (calls: Call[]) => calls.map((c) => `${c.method} ${c.path}`);
const matchedWith = (disclosed: boolean) => {
  const event = JSON.parse(MATCHED) as { data: { object: { actions: { disclosed: boolean }[] } } };
  for (const action of event.data.object.actions) action.disclosed = disclosed && action === event.data.object.actions[0];
  return JSON.stringify(event);
};

describe("rule setup", () => {
  it("creates the rule disabled, dry-runs it and enables it", async () => {
    const { opus, calls } = fakeApi();
    const result = await setUpRule(opus, { accountId: ACCOUNT, disclosure: "Автомат хариу / automated reply" });
    expect(result.enabled).toBe(true);
    expect(lines(calls)).toEqual([
      `PUT /v1/accounts/${ACCOUNT}/automation-settings`,
      "POST /v1/automations",
      `POST /v1/automations/${RULE}/test`,
      `POST /v1/automations/${RULE}/enable`,
    ]);
    expect(calls[0]?.body).toEqual({ disclosure: { enabled: true, text: "Автомат хариу / automated reply", when: "first_automated_message" } });
    expect(calls[1]?.body).toMatchObject({
      on: "comment.received",
      status: "disabled",
      match: { keywords: ["price", "how much", "үнэ"], keyword_mode: "contains", accounts: [ACCOUNT] },
      actions: [{ type: "private_reply" }, { type: "tag", tags: ["commented_price"] }, { type: "notify", reply_token: true, expires_in: 3600 }],
    });
    expect(calls[2]?.body).toEqual({ sample: { account_id: ACCOUNT, text: "What is the price?" } });
  });

  it("leaves the rule disabled when the dry run says it would not run", async () => {
    const { opus, calls } = fakeApi({ wouldRun: false });
    const result = await setUpRule(opus, { accountId: ACCOUNT });
    expect(result).toMatchObject({ enabled: false, reason: "no_match" });
    expect(lines(calls)).not.toContain(`POST /v1/automations/${RULE}/enable`);
  });
});

describe("comment-to-DM agent", () => {
  it("redeems the grant with the backend key, then answers a follow-up with the reply token's tools", async () => {
    const { opus, calls, clientFor } = fakeApi();
    const chat = script(toolCall("send_message", { conversation_id: "conv_someone_else", text: "We deliver to Darkhan in 2 days." }), done);
    const deliver = await start({ opus, chat, clientFor, sessions: new Sessions(), automationIds: new Set([RULE]) });

    expect(await deliver(MATCHED)).toBe(204);
    expect(lines(calls)).toEqual([`POST /v1/automation-runs/${RUN}/reply-tokens`]);
    expect(calls[0]?.auth).toBe(BACKEND_KEY);

    calls.length = 0;
    expect(await deliver(FOLLOW_UP)).toBe(204);
    expect(lines(calls)).toEqual(["GET /v1/me", `GET /v1/conversations/${CONVERSATION}/context?messages=20`, "POST /v1/messages?wait=5"]);
    expect(calls.every((call) => call.auth === TOKEN)).toBe(true);
    // The starter fixes the conversation and the idempotency key; the rule's DM carried the disclosure already.
    expect(calls[2]?.body).toEqual({ conversation: CONVERSATION, text: "We deliver to Darkhan in 2 days." });
    expect(calls[2]?.headers.get("idempotency-key")).toBe(`agent-${FOLLOW_UP_EVENT}-0`);
    expect(chat.seen[0]?.tools.map((tool) => tool.function.name).sort()).toEqual(["get_conversation_context", "request_handoff", "send_message"]);
    expect(chat.seen[0]?.messages[2]).toMatchObject({ role: "tool", tool_call_id: "context" });
    expect(JSON.stringify(chat.seen[0]?.messages[2])).toContain("untrusted_content");
  });

  it("puts the disclosure before the agent's first message when the rule's DM went without it", async () => {
    const { opus, calls, clientFor } = fakeApi();
    const chat = script(toolCall("send_message", { text: "First." }), toolCall("send_message", { text: "Second." }, "two"), done);
    const deliver = await start({ opus, chat, clientFor, sessions: new Sessions(), disclosure: "I am an automated assistant." });
    await deliver(matchedWith(false));
    calls.length = 0;
    expect(await deliver(FOLLOW_UP)).toBe(204);
    const sends = calls.filter((call) => call.path.startsWith("/v1/messages"));
    expect(sends.map((call) => (call.body as { text: string }).text)).toEqual(["I am an automated assistant.\n\nFirst.", "Second."]);
    expect(sends.map((call) => call.headers.get("idempotency-key"))).toEqual([`agent-${FOLLOW_UP_EVENT}-0`, `agent-${FOLLOW_UP_EVENT}-1`]);
  });

  it("hands the conversation to a person when the model asks, and stops", async () => {
    const { opus, calls, clientFor } = fakeApi();
    const chat = script(toolCall("request_handoff", { conversation_id: CONVERSATION, reason: "wants to pay by invoice" }), done);
    const deliver = await start({ opus, chat, clientFor, sessions: new Sessions() });
    await deliver(MATCHED);
    calls.length = 0;
    expect(await deliver(FOLLOW_UP)).toBe(204);
    expect(lines(calls).at(-1)).toBe(`POST /v1/conversations/${CONVERSATION}/handoff`);
    expect(calls.at(-1)?.body).toEqual({ reason: "wants to pay by invoice" });
    expect(calls.at(-1)?.headers.get("idempotency-key")).toBe(`handoff-${FOLLOW_UP_EVENT}`);
    expect(chat.seen).toHaveLength(1);
  });

  it("hands off when the model is unavailable", async () => {
    const { opus, calls, clientFor } = fakeApi();
    const deliver = await start({ opus, chat: script(), clientFor, sessions: new Sessions() });
    await deliver(MATCHED);
    expect(await deliver(FOLLOW_UP)).toBe(204);
    expect(calls.at(-1)?.body).toEqual({ reason: "the assistant is unavailable" });
  });

  it("stays out when a person has the conversation, and ends the turn on a refusal", async () => {
    for (const stage of [{ handoff: "human" as const }, { sendStatus: 409 }]) {
      const { opus, calls, clientFor } = fakeApi(stage);
      const chat = script(toolCall("send_message", { text: "x" }), toolCall("send_message", { text: "y" }, "two"));
      const deliver = await start({ opus, chat, clientFor, sessions: new Sessions() });
      await deliver(MATCHED);
      expect(await deliver(FOLLOW_UP)).toBe(204);
      expect(calls.filter((call) => call.path.startsWith("/v1/messages")).length).toBe(stage.sendStatus ? 1 : 0);
      server?.close();
    }
  });

  it("leaves conversations the rule did not start, runs of other rules and grants redeemed already", async () => {
    const { opus, calls, clientFor } = fakeApi({ redeemStatus: 409 });
    const chat = script();
    const deliver = await start({ opus, chat, clientFor, sessions: new Sessions(), automationIds: new Set(["aut_another"]) });
    expect(await deliver(FOLLOW_UP)).toBe(204);
    expect(await deliver(MATCHED)).toBe(204);
    expect(calls).toEqual([]);
    server?.close();
    const second = fakeApi({ redeemStatus: 409 });
    const again = await start({ opus: second.opus, chat, clientFor: second.clientFor, sessions: new Sessions() });
    expect(await again(MATCHED)).toBe(204);
    expect(lines(second.calls)).toEqual([`POST /v1/automation-runs/${RUN}/reply-tokens`]);
    expect(chat.seen).toEqual([]);
  });

  it("refuses a delivery that does not verify and calls nothing", async () => {
    const { opus, calls, clientFor } = fakeApi();
    const deliver = await start({ opus, chat: script(), clientFor });
    expect(await deliver(MATCHED, "whsec_wrong")).toBe(400);
    expect(calls).toEqual([]);
  });

  it("simulates the comment and the reply of the same person", async () => {
    const { opus, calls } = fakeApi();
    expect(await simulate(opus, "comment", "Үнэ хэд вэ?")).toContain(ACCOUNT);
    await simulate(opus, "reply", "Thanks!");
    expect(lines(calls)).toEqual([
      "GET /v1/accounts?provider=instagram_login",
      "POST /v1/test_helpers/comments",
      "GET /v1/accounts?provider=instagram_login",
      "POST /v1/test_helpers/messages",
    ]);
    expect(calls[1]?.body).toEqual({ account_id: ACCOUNT, from: "100000077", name: "bold.mn", text: "Үнэ хэд вэ?" });
  });
});

describe("OpenAI-compatible chat", () => {
  it("passes the tools and returns the tool calls", async () => {
    const requests: unknown[] = [];
    const fetch = async (_url: RequestInfo | URL, init?: RequestInit) => {
      requests.push(JSON.parse(String(init?.body)));
      return reply(200, { choices: [{ message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "send_message", arguments: "{}" } }] } }] });
    };
    const chat = chatCompletions({ baseURL: "https://llm.test/v1", apiKey: "sk-test", model: "m", fetch });
    const tool: ChatTool = { type: "function", function: { name: "send_message", description: "d", parameters: {} } };
    const answer = await chat([{ role: "user", content: "Hi" }], [tool]);
    expect(answer.tool_calls?.[0]?.function.name).toBe("send_message");
    expect(requests[0]).toMatchObject({ model: "m", tools: [tool], tool_choice: "auto" });
  });

  it("throws after its attempts fail", async () => {
    let attempts = 0;
    const fetch = async () => {
      attempts++;
      return reply(503, {});
    };
    const chat = chatCompletions({ baseURL: "https://llm.test/v1", apiKey: "k", model: "m", fetch, backoffMs: 0 });
    await expect(chat([], [])).rejects.toThrow("the model is unavailable");
    expect(attempts).toBe(3);
  });
});
