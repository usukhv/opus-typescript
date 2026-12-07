import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { Opus } from "@opusmn/sdk";
import { createListener } from "../src/app.js";
import { CLOSING, QUESTIONS, normalize, parseAnswer } from "../src/questions.js";
import { setUp, starterRuleIds } from "../src/setup.js";
import { simulate } from "../src/simulate.js";
import { renderForSms, smsSegments } from "../src/sms.js";

// Offline: the SDK's fetch is a stub that plays the Opus API and keeps one contact whose fields and tags the
// starter changes; the webhooks are built from examples/testdata and signed here with a made-up secret.

const SECRET = "whsec_smoke_test_secret";
const testdata = (name: string) => readFileSync(new URL(`../../testdata/${name}`, import.meta.url), "utf8");
const json = (name: string) => JSON.parse(testdata(name)) as Record<string, unknown>;
const CONVERSATION = "conv_06gx78qz55y7fenx2fk23c3g34";
const CONTACT = "ct_3p8r5t7v9x2z4b6d8f0h1k3m5n";
const ACCOUNT = "acct_bnqgmf4f1s58qcx45xqkr7cy20";
const RULE = "aut_keywordrule0000000000000001";
const RUN = "autrun_06gx78qz55y9n1pvg3m1mteptm";
const TRIGGER = "msg_trigger0000000000000000001";

interface Call {
  method: string;
  path: string;
  headers: Headers;
  body: unknown;
}

interface Stage {
  existingFields?: string[];
  handoff?: "agent" | "human";
  quickReplies?: boolean;
  wouldRun?: boolean;
  sendStatus?: number;
}

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

interface FakeContact {
  fields: Record<string, string | number | boolean>;
  tags: string[];
}

function fakeApi(stage: Stage = {}): { opus: Opus; calls: Call[]; contact: FakeContact } {
  const calls: Call[] = [];
  const contact: FakeContact = { fields: {}, tags: [] };
  let handoff = stage.handoff ?? "agent";
  let rules = 0;
  const fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    const text = await request.text();
    const body = text ? (JSON.parse(text) as Record<string, unknown>) : null;
    calls.push({ method: request.method, path: url.pathname + url.search, headers: request.headers, body });
    const path = url.pathname;
    if (path === "/v1/contact_fields" && request.method === "GET") {
      const data = (stage.existingFields ?? []).map((key) => ({ object: "contact_field", key, status: "active" }));
      return reply(200, { object: "list", data, has_more: false, next_cursor: null });
    }
    if (path === "/v1/contact_fields") return reply(201, { object: "contact_field", ...body, status: "active" });
    if (path === "/v1/automations" && request.method === "POST") {
      rules++;
      return reply(201, { ...json("automation.json"), ...body, id: `aut_rule${rules}` });
    }
    if (path === "/v1/automations") {
      const data = [
        { id: RULE, metadata: { starter: "lead-qualify" } },
        { id: "aut_other", metadata: {} },
      ];
      return reply(200, { object: "list", data, has_more: false, next_cursor: null });
    }
    if (path.endsWith("/test")) {
      const test = json("automation-test.json");
      if (stage.wouldRun === false) Object.assign(test, { would_run: false, reason: "no_match", actions: [] });
      return reply(200, test);
    }
    if (path.endsWith("/enable")) return reply(200, { ...json("automation.json"), id: path.split("/")[3], status: "enabled" });
    if (path === `/v1/accounts/${ACCOUNT}/link`) {
      return reply(200, { object: "account_link", account_id: ACCOUNT, channel: "messenger", ref: "lead", text: null, url: "https://m.me/opus.test?ref=lead" });
    }
    if (path === `/v1/contacts/${CONTACT}` && request.method === "PATCH") {
      for (const [key, value] of Object.entries((body?.fields ?? {}) as Record<string, string | number | boolean | null>)) {
        if (value === null) delete contact.fields[key];
        else contact.fields[key] = value;
      }
    }
    if (path === `/v1/contacts/${CONTACT}/tags`) contact.tags = [...new Set([...contact.tags, ...(body?.tags as string[])])].sort();
    if (path.startsWith(`/v1/contacts/${CONTACT}`)) return reply(200, { object: "contact", id: CONTACT, fields: { ...contact.fields }, tags: contact.tags });
    if (path === `/v1/conversations/${CONVERSATION}/context`) {
      const context = json("conversation-context.json") as {
        handoff: { state: string };
        conversation: { channel: string };
        capabilities: { allowed: string[] };
      };
      context.handoff.state = handoff;
      context.conversation.channel = "messenger";
      if (stage.quickReplies !== false) context.capabilities.allowed.push("quick_replies", "buttons");
      return reply(200, context);
    }
    if (path === `/v1/conversations/${CONVERSATION}/handoff`) {
      handoff = "human";
      return reply(200, { object: "conversation_handoff" });
    }
    if (path === "/v1/messages" && stage.sendStatus === 409) return reply(409, { code: "conversation_handed_off", detail: "a person has it" });
    if (path === "/v1/messages") return reply(202, { id: `msg_out${calls.length}`, object: "message", status: "queued" });
    if (path === "/v1/accounts") return reply(200, { object: "list", data: [{ id: ACCOUNT, object: "account" }], has_more: false, next_cursor: null });
    if (path === "/v1/test_helpers/messages") {
      return reply(202, { object: "simulated_event", kind: "message", status: "queued", account_id: ACCOUNT, from: "100000055" });
    }
    return reply(404, { code: "not_found" });
  };
  return { opus: new Opus({ apiKey: "opus_test_smoke", baseURL: "https://api.opus.test/v1", fetch, maxRetries: 0 }), calls, contact };
}

/** `automation.matched` of the keyword rule on the trigger message. */
function matched(): string {
  const event = json("automation-matched.json") as { data: { object: Record<string, unknown>; reply_grant: unknown } };
  Object.assign(event.data.object, {
    automation_id: RULE,
    trigger: { type: "message.received", event_id: "evt_trigger", conversation_id: CONVERSATION, message_id: TRIGGER, comment_id: null, contact_id: CONTACT },
  });
  event.data.reply_grant = null;
  return JSON.stringify(event);
}

/** `message.received` on Messenger with this id and text, maybe a tapped quick reply. */
function message(id: string, text: string, quickReply?: string): string {
  const event = json("message-received.json") as {
    id: string;
    data: { object: Record<string, unknown>; conversation: Record<string, unknown> };
  };
  event.id = `evt_${id}`;
  Object.assign(event.data.object, { id, text, channel: "messenger" });
  if (quickReply) {
    event.data.object.entry_point = { type: "quick_reply", ref: quickReply, title: text, ad_id: null, ad: null, source: null, reaction: null, story: null };
  }
  event.data.conversation.channel = "messenger";
  return JSON.stringify(event);
}

function signed(body: string, secret = SECRET): Record<string, string> {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return { "content-type": "application/json", "opus-signature": `t=${t},v1=${v1}` };
}

let server: Server | undefined;
afterEach(() => server?.close());

async function start(opus: Opus): Promise<(body: string, secret?: string) => Promise<number>> {
  server = createServer(createListener({ opus, ruleIds: new Set([RULE]), webhookSecret: SECRET })).listen(0, "127.0.0.1");
  await new Promise((resolve) => server?.once("listening", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return async (body, secret = SECRET) => (await fetch(`${base}/hooks/opus`, { method: "POST", headers: signed(body, secret), body })).status;
}

const sends = (calls: Call[]) => calls.filter((call) => call.path === "/v1/messages");
const lines = (calls: Call[]) => calls.map((c) => `${c.method} ${c.path}`);

describe("setup", () => {
  it("creates only the missing fields, then each rule disabled, dry-run and enabled, then the link", async () => {
    const { opus, calls } = fakeApi({ existingFields: ["lead_stage", "lead_name"] });
    const result = await setUp(opus, ACCOUNT);
    expect(result.fields).toEqual({
      created: ["lead_source", "lead_interest", "lead_budget", "lead_timeline", "lead_last_message", "lead_reasked"],
      existing: ["lead_stage", "lead_name"],
    });
    const budget = calls.find((call) => (call.body as { key?: string } | null)?.key === "lead_budget");
    expect(budget?.body).toEqual({ key: "lead_budget", label: "Lead: budget", type: "enum", options: ["lt_1m", "1m_5m", "gt_5m"] });
    expect(budget?.headers.get("idempotency-key")).toBe("lead-field-lead_budget");
    expect(lines(calls).slice(7)).toEqual([
      "POST /v1/automations",
      "POST /v1/automations/aut_rule1/test",
      "POST /v1/automations/aut_rule1/enable",
      "POST /v1/automations",
      "POST /v1/automations/aut_rule2/test",
      "POST /v1/automations/aut_rule2/enable",
      `GET /v1/accounts/${ACCOUNT}/link?ref=lead`,
    ]);
    expect(calls[7]?.body).toMatchObject({
      on: "message.received",
      status: "disabled",
      match: { keywords: ["бүртгүүл", "signup", "lead"], keyword_mode: "contains", accounts: [ACCOUNT] },
      actions: [{ type: "tag", tags: ["lead"] }, { type: "set_field", key: "lead_source", value: "keyword" }],
      metadata: { starter: "lead-qualify" },
    });
    expect(calls[8]?.body).toEqual({ sample: { account_id: ACCOUNT, text: "Бүртгүүлэх" } });
    expect(calls[10]?.body).toMatchObject({ match: { entry_point_type: "link", ref: "lead" } });
    expect(calls[11]?.body).toEqual({ sample: { account_id: ACCOUNT, ref: "lead", entry_point_type: "link" } });
    expect(result.rules.every((rule) => rule.enabled)).toBe(true);
    expect(result.link.url).toBe("https://m.me/opus.test?ref=lead");
  });

  it("leaves a rule disabled when its dry run says it would not run, and finds the starter's rules", async () => {
    const { opus, calls } = fakeApi({ wouldRun: false, existingFields: ["lead_stage"] });
    const result = await setUp(opus, ACCOUNT);
    expect(result.rules.map((rule) => rule.enabled)).toEqual([false, false]);
    expect(lines(calls).filter((line) => line.endsWith("/enable"))).toEqual([]);
    expect([...(await starterRuleIds(opus))]).toEqual([RULE]);
  });
});

describe("lead qualification", () => {
  it("asks every question in Mongolian, stores the answers and hands a hot lead to a person", async () => {
    const { opus, calls, contact } = fakeApi();
    const deliver = await start(opus);

    expect(await deliver(matched())).toBe(204);
    expect(sends(calls).at(-1)?.body).toEqual({ conversation: CONVERSATION, text: QUESTIONS.name.text });
    expect(sends(calls).at(-1)?.headers.get("idempotency-key")).toBe(`ask-${RUN}`);
    expect(contact.fields).toEqual({ lead_stage: "name", lead_last_message: TRIGGER });

    // The trigger message arrives after its run: it is not an answer.
    expect(await deliver(message(TRIGGER, "Бүртгүүлэх"))).toBe(204);
    expect(sends(calls)).toHaveLength(1);

    await deliver(message("msg_a1", "  Бат  "));
    expect(contact.fields).toMatchObject({ lead_name: "Бат", lead_stage: "interest", lead_last_message: "msg_a1" });
    expect(sends(calls).at(-1)?.body).toEqual({
      conversation: CONVERSATION,
      text: QUESTIONS.interest.text,
      quick_replies: [
        { title: "Вэб сайт", payload: "lead_interest:web" },
        { title: "Чатбот", payload: "lead_interest:chatbot" },
        { title: "Маркетинг", payload: "lead_interest:marketing" },
      ],
    });
    expect(sends(calls).at(-1)?.headers.get("idempotency-key")).toBe("ask-msg_a1");

    await deliver(message("msg_a2", "Чатбот", "lead_interest:chatbot"));
    expect(contact.fields).toMatchObject({ lead_interest: "chatbot", lead_stage: "budget" });

    await deliver(message("msg_a3", "юу гэсэн үг вэ?"));
    expect(contact.fields).toMatchObject({ lead_stage: "budget", lead_reasked: true });
    expect((sends(calls).at(-1)?.body as { text: string }).text).toBe(QUESTIONS.budget.hint);

    await deliver(message("msg_a4", "5 саяас ДЭЭШ"));
    expect(contact.fields).toMatchObject({ lead_budget: "gt_5m", lead_stage: "timeline" });
    expect(contact.fields.lead_reasked).toBeUndefined();

    // A retried delivery of a handled answer changes nothing.
    const before = sends(calls).length;
    await deliver(message("msg_a4", "5 саяас ДЭЭШ"));
    expect(sends(calls)).toHaveLength(before);

    await deliver(message("msg_a5", "2"));
    expect(contact.fields).toMatchObject({ lead_timeline: "this_quarter", lead_stage: "done" });
    expect(contact.tags).toEqual(["hot_lead", "lead"]);
    expect(sends(calls).at(-1)?.body).toEqual({ conversation: CONVERSATION, text: CLOSING });
    const handoff = calls.at(-2);
    expect(handoff?.path).toBe(`/v1/conversations/${CONVERSATION}/handoff`);
    expect(handoff?.body).toEqual({
      reason: "Qualified lead (hot): name Бат, interest chatbot, budget gt_5m, timeline this_quarter",
    });
    expect(handoff?.headers.get("idempotency-key")).toBe("handoff-msg_a5");

    // Done: later messages are the team's.
    const after = calls.length;
    await deliver(message("msg_a6", "Баярлалаа"));
    expect(lines(calls.slice(after))).toEqual([`GET /v1/contacts/${CONTACT}`]);
  });

  it("ignores the trigger message when it arrives before its run", async () => {
    const { opus, calls, contact } = fakeApi();
    const deliver = await start(opus);
    await deliver(message(TRIGGER, "Бүртгүүлэх"));
    expect(sends(calls)).toEqual([]);
    await deliver(matched());
    await deliver(message(TRIGGER, "Бүртгүүлэх"));
    expect(sends(calls)).toHaveLength(1);
    expect(contact.fields.lead_stage).toBe("name");
  });

  it("hands off after a second answer it cannot read", async () => {
    const { opus, calls, contact } = fakeApi();
    contact.fields = { lead_stage: "interest", lead_name: "Саруул", lead_reasked: true, lead_last_message: "msg_old" };
    const deliver = await start(opus);
    await deliver(message("msg_b1", "??"));
    expect(calls.at(-2)?.body).toEqual({ reason: "Could not read the answer to the interest question. Qualified lead (nurture): name Саруул, interest ?, budget ?, timeline ?" });
    expect(contact.fields.lead_stage).toBe("done");
  });

  it("numbers the options where quick replies cannot be tapped", async () => {
    const { opus, calls, contact } = fakeApi({ quickReplies: false });
    contact.fields = { lead_stage: "name", lead_last_message: TRIGGER };
    const deliver = await start(opus);
    await deliver(message("msg_c1", "Bold"));
    expect(sends(calls).at(-1)?.body).toEqual({ conversation: CONVERSATION, text: renderForSms(QUESTIONS.interest) });
  });

  it("stays out when a person has the conversation, and ends the delivery on a refusal", async () => {
    const human = fakeApi({ handoff: "human" });
    let deliver = await start(human.opus);
    expect(await deliver(matched())).toBe(204);
    expect(sends(human.calls)).toEqual([]);
    expect(human.contact.fields).toEqual({});
    server?.close();
    const refused = fakeApi({ sendStatus: 409 });
    deliver = await start(refused.opus);
    expect(await deliver(matched())).toBe(204);
    expect(refused.contact.fields).toEqual({});
  });

  it("leaves runs of other rules alone and refuses a delivery that does not verify", async () => {
    const { opus, calls } = fakeApi();
    const deliver = await start(opus);
    expect(await deliver(matched().replace(RULE, "aut_other"))).toBe(204);
    expect(calls).toEqual([]);
    expect(await deliver(matched(), "whsec_wrong")).toBe(400);
    expect(calls).toEqual([]);
  });

  it("simulates a tap on a quick reply of the test Page", async () => {
    const { opus, calls } = fakeApi();
    expect(await simulate(opus, { kind: "tap", payload: "lead_budget:gt_5m", title: "5 саяас дээш" })).toContain(ACCOUNT);
    expect(lines(calls)).toEqual(["GET /v1/accounts?provider=facebook_page", "POST /v1/test_helpers/messages"]);
    expect(calls[1]?.body).toEqual({
      account_id: ACCOUNT,
      from: "100000055",
      name: "Bat",
      text: "5 саяас дээш",
      entry_point: { type: "quick_reply", ref: "lead_budget:gt_5m" },
    });
  });
});

describe("answers", () => {
  it("normalizes like Opus and reads titles, synonyms, numbers and payloads", () => {
    expect(normalize("Өнөөдөр ҮНЭ, ёстой!")).toBe("оноодор унэ естои");
    expect(parseAnswer(QUESTIONS.interest, { text: "ВЭБ САЙТ" })).toBe("web");
    expect(parseAnswer(QUESTIONS.interest, { text: "бот хэрэгтэй байна" })).toBe("chatbot");
    expect(parseAnswer(QUESTIONS.budget, { text: "1" })).toBe("lt_1m");
    expect(parseAnswer(QUESTIONS.timeline, { text: "x", payload: "lead_timeline:later" })).toBe("later");
    expect(parseAnswer(QUESTIONS.timeline, { text: "x", payload: "lead_budget:gt_5m" })).toBeUndefined();
    expect(parseAnswer(QUESTIONS.name, { text: "   " })).toBeUndefined();
  });
});

describe("SMS segments", () => {
  it("counts GSM-7 and UCS-2 the way operators bill them", () => {
    expect(smsSegments("Hello")).toEqual({ encoding: "gsm7", units: 5, segments: 1, perSegment: 160 });
    expect(smsSegments("a".repeat(160)).segments).toBe(1);
    expect(smsSegments("a".repeat(161))).toEqual({ encoding: "gsm7", units: 161, segments: 2, perSegment: 153 });
    expect(smsSegments("{}").units).toBe(4);
    expect(smsSegments("б".repeat(70))).toEqual({ encoding: "ucs2", units: 70, segments: 1, perSegment: 70 });
    expect(smsSegments("б".repeat(71))).toEqual({ encoding: "ucs2", units: 71, segments: 2, perSegment: 67 });
    expect(smsSegments("Hello Бат").encoding).toBe("ucs2");
  });

  it("fits every question, as SMS renders it, and the closing message in one Cyrillic segment", () => {
    for (const question of Object.values(QUESTIONS)) {
      const count = smsSegments(renderForSms(question));
      expect(count, renderForSms(question)).toMatchObject({ encoding: "ucs2", segments: 1 });
      expect(smsSegments(question.hint).segments).toBe(1);
    }
    expect(smsSegments(CLOSING).segments).toBe(1);
  });
});
