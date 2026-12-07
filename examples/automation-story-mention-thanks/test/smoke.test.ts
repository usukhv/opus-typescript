import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { Opus } from "@opusmn/sdk";
import { createListener, type AppOptions } from "../src/app.js";
import { FALLBACK_TEXT } from "../src/handler.js";
import { setUpRule, THANKS_EN, THANKS_MN } from "../src/rule.js";
import { simulate } from "../src/simulate.js";

// Offline: the SDK's fetch is a stub that plays the Opus API, and the webhooks are signed here with a made-up
// secret.

const SECRET = "whsec_smoke_test_secret";
const testdata = (name: string) => readFileSync(new URL(`../../testdata/${name}`, import.meta.url), "utf8");
const json = (name: string) => JSON.parse(testdata(name)) as Record<string, unknown>;
const STORY = testdata("story-mention-received.json");
const PLAIN = testdata("message-received.json");
const STORY_EVENT = "evt_5d7f9h1k3m5p7r9t1v3x5z7b9c";
const CONVERSATION = "conv_8j0m2p4r6t8v0x2z4b6d8f0h2k";
const CONTACT = "ct_6q8s0u2w4y6a8c0e2g4j6m8p0r";
const ACCOUNT = "acct_4h6k8m0p2r4t6v8x0z2b4d6f8g";
const RULE = "aut_06gx78qz55y9n1pvg3m1mteptm";
const RUN = "autrun_06gx78qz55y9n1pvg3m1mteptm";

interface Call {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

interface Stage {
  ruleStatus?: "enabled" | "disabled" | "missing";
  handoff?: "agent" | "human";
  wouldRun?: boolean;
  replyPrediction?: { would: string; reason: string | null };
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeApi(stage: Stage = {}): { opus: Opus; calls: Call[] } {
  const calls: Call[] = [];
  const rule = { ...json("automation.json"), on: "message.received", status: stage.ruleStatus ?? "enabled" };
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    calls.push({ method: request.method, path: url.pathname + url.search, headers: request.headers, body: text ? JSON.parse(text) : null });
    const path = url.pathname;
    if (path === "/v1/automations") return reply(201, { ...rule, status: "disabled" });
    if (path === `/v1/automations/${RULE}/test`) {
      const test = { ...json("automation-test.json"), on: "message.received" } as Record<string, unknown>;
      test.actions = [
        { index: 0, type: "reply", would: "run", reason: null, detail: "queues the message", ...stage.replyPrediction },
        { index: 1, type: "tag", would: "run", reason: null, detail: "changes the person's contact" },
      ];
      if (stage.wouldRun === false) Object.assign(test, { matched: false, would_run: false, reason: "no_match", actions: [] });
      return reply(200, test);
    }
    if (path === `/v1/automations/${RULE}/enable`) return reply(200, { ...rule, status: "enabled" });
    if (path === `/v1/automations/${RULE}`) {
      return stage.ruleStatus === "missing" ? reply(404, { code: "not_found", detail: "no such automation" }) : reply(200, rule);
    }
    if (path === `/v1/conversations/${CONVERSATION}/context`) {
      const context = json("conversation-context.json") as { handoff: { state: string } };
      context.handoff.state = stage.handoff ?? "agent";
      return reply(200, context);
    }
    if (path === "/v1/messages") return reply(202, { id: "msg_7m3qk2x9vb4n6p8r1s5t0w2y3z", object: "message", status: "queued" });
    if (path === `/v1/contacts/${CONTACT}/tags`) return reply(200, { id: CONTACT, object: "contact", tags: ["story_mention"] });
    if (path === "/v1/accounts") return reply(200, { object: "list", data: [{ id: ACCOUNT, object: "account" }], has_more: false, next_cursor: null });
    if (path === "/v1/test_helpers/messages") {
      return reply(202, { object: "simulated_event", kind: "message", status: "queued", account_id: ACCOUNT, from: "100000088" });
    }
    return reply(404, { code: "not_found" });
  };
  return { opus: new Opus({ apiKey: "opus_test_smoke", baseURL: "https://api.opus.test/v1", fetch, maxRetries: 0 }), calls };
}

/** An `automation.action_failed` of the rule: its reply failed with `code`. */
function actionFailed(code: string): string {
  const event = json("automation-matched.json") as {
    id: string;
    type: string;
    data: { object: { trigger: Record<string, unknown>; actions: unknown[] }; reply_grant?: unknown; action?: unknown };
  };
  event.id = "evt_9b1d3f5h7k9m1p3r5t7v9x1z3c";
  event.type = "automation.action_failed";
  const failed = { index: 0, type: "reply", status: "failed", reason: null, error: { code, message: "the reply was refused" }, message_id: null, comment_id: null, disclosed: false };
  Object.assign(event.data.object.trigger, { type: "message.received", conversation_id: CONVERSATION, message_id: "msg_2b4d6f8h0k2m4p6r8t0v2x4z6a", comment_id: null });
  event.data.object.actions = [failed];
  delete event.data.reply_grant;
  event.data.action = failed;
  return JSON.stringify(event);
}

function signed(body: string, secret = SECRET): Record<string, string> {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { "content-type": "application/json", "opus-signature": `t=${t},v1=${v1}` };
}

let server: Server | undefined;
afterEach(() => server?.close());

async function deliver(options: AppOptions, body: string, secret = SECRET): Promise<number> {
  server = createServer(createListener({ ...options, webhookSecret: SECRET })).listen(0, "127.0.0.1");
  await new Promise((resolve) => server?.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const status = (await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(body, secret), body })).status;
  server.close();
  return status;
}

const lines = (calls: Call[]) => calls.map((c) => `${c.method} ${c.path}`);

describe("rule setup", () => {
  it("creates the rule disabled, dry-runs a story mention and enables it", async () => {
    const { opus, calls } = fakeApi({ replyPrediction: { would: "skip", reason: "no_conversation" } });
    const result = await setUpRule(opus, { accountId: ACCOUNT, text: THANKS_MN });
    expect(result.enabled).toBe(true);
    expect(lines(calls)).toEqual(["POST /v1/automations", `POST /v1/automations/${RULE}/test`, `POST /v1/automations/${RULE}/enable`]);
    expect(calls[0]?.body).toEqual({
      name: "Story mention thanks (starter)",
      on: "message.received",
      status: "disabled",
      match: { entry_point_type: "story_mention", channel: "instagram", accounts: [ACCOUNT] },
      actions: [{ type: "reply", text: THANKS_MN }, { type: "tag", tags: ["story_mention"] }],
      limits: { cooldown_seconds: 86400 },
      metadata: { starter: "story-mention-thanks" },
    });
    expect(calls[1]?.body).toEqual({ sample: { account_id: ACCOUNT, entry_point_type: "story_mention" } });
  });

  it("leaves the rule disabled when the dry run says it would not run", async () => {
    for (const stage of [{ wouldRun: false }, { replyPrediction: { would: "skip", reason: "outside_window" } }]) {
      const { opus, calls } = fakeApi(stage);
      const result = await setUpRule(opus, { accountId: ACCOUNT });
      expect(result.enabled).toBe(false);
      expect(result.reason).toMatch(stage.wouldRun === false ? /no_match/ : /reply would skip: outside_window/);
      expect(lines(calls)).not.toContain(`POST /v1/automations/${RULE}/enable`);
    }
  });
});

describe("story mention fallback handler", () => {
  it("does nothing while the rule is enabled: the rule thanks them", async () => {
    const { opus, calls } = fakeApi({ ruleStatus: "enabled" });
    expect(await deliver({ opus, ruleId: RULE }, STORY)).toBe(204);
    expect(lines(calls)).toEqual([`GET /v1/automations/${RULE}`]);
  });

  it("thanks and tags the person itself when there is no enabled rule", async () => {
    for (const stage of [{ ruleStatus: "disabled" as const }, { ruleStatus: "missing" as const }, {}]) {
      const { opus, calls } = fakeApi(stage);
      const ruleId = "ruleStatus" in stage ? RULE : undefined;
      expect(await deliver({ opus, ...(ruleId ? { ruleId } : {}) }, STORY)).toBe(204);
      expect(lines(calls)).toEqual([
        ...(ruleId ? [`GET /v1/automations/${RULE}`] : []),
        `GET /v1/conversations/${CONVERSATION}/context?messages=1`,
        "POST /v1/messages",
        `POST /v1/contacts/${CONTACT}/tags`,
      ]);
      const send = calls.find((call) => call.path === "/v1/messages");
      expect(send?.body).toEqual({ conversation: CONVERSATION, text: THANKS_EN });
      expect(send?.headers.get("idempotency-key")).toBe(`thanks-${STORY_EVENT}`);
      expect(calls.at(-1)?.body).toEqual({ tags: ["story_mention"] });
    }
  });

  it("stays out when a person has the conversation", async () => {
    const { opus, calls } = fakeApi({ handoff: "human" });
    expect(await deliver({ opus }, STORY)).toBe(204);
    expect(lines(calls)).toEqual([`GET /v1/conversations/${CONVERSATION}/context?messages=1`]);
  });

  it("sends a plain fallback when the rule's reply failed", async () => {
    const { opus, calls } = fakeApi();
    expect(await deliver({ opus, ruleId: RULE }, actionFailed("text_too_long"))).toBe(204);
    expect(lines(calls)).toEqual(["POST /v1/messages"]);
    expect(calls[0]?.body).toEqual({ conversation: CONVERSATION, text: FALLBACK_TEXT });
    expect(calls[0]?.headers.get("idempotency-key")).toBe(`thanks-fallback-${RUN}`);
  });

  it("sends no fallback when a second message would fail the same way, or for another rule", async () => {
    const { opus, calls } = fakeApi();
    expect(await deliver({ opus, ruleId: RULE }, actionFailed("outside_window"))).toBe(204);
    expect(await deliver({ opus, ruleId: "aut_another" }, actionFailed("text_too_long"))).toBe(204);
    expect(calls).toEqual([]);
  });

  it("ignores messages that are not story mentions", async () => {
    const { opus, calls } = fakeApi();
    expect(await deliver({ opus, ruleId: RULE }, PLAIN)).toBe(204);
    expect(calls).toEqual([]);
  });

  it("refuses a delivery that does not verify and calls nothing", async () => {
    const { opus, calls } = fakeApi();
    expect(await deliver({ opus }, STORY, "whsec_wrong")).toBe(400);
    expect(calls).toEqual([]);
  });

  it("simulates a story mention of the test Instagram account", async () => {
    const { opus, calls } = fakeApi();
    expect(await simulate(opus)).toContain(ACCOUNT);
    expect(lines(calls)).toEqual(["GET /v1/accounts?provider=instagram_login", "POST /v1/test_helpers/messages"]);
    expect(calls[1]?.body).toEqual({ account_id: ACCOUNT, from: "100000088", name: "saraa.mn", entry_point: { type: "story_mention" } });
  });
});
