import { describe, expect, it } from "vitest";

import {
  ConflictError,
  NotFoundError,
  RateLimitError,
  UnprocessableEntityError,
  type Opus,
  type OpusError,
} from "../src/index.js";
import { client, json, list, mockFetch, problem, type RecordedCall } from "./helpers.js";

const empty = list([], null);
const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

/** Runs the calls against a fetch that answers every one with an empty list, and returns what was sent. */
async function record(run: (opus: Opus) => Promise<unknown>): Promise<RecordedCall[]> {
  const { calls, fetch } = mockFetch(json(empty));
  await run(client(fetch));
  return calls;
}

async function failure(response: Response, run: (opus: Opus) => PromiseLike<unknown>): Promise<OpusError> {
  const { fetch } = mockFetch(response);
  try {
    await run(client(fetch, { maxRetries: 0 }));
  } catch (error) {
    return error as OpusError;
  }
  throw new Error("expected the call to fail");
}

describe("accounts and connect", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.accounts.list({ workspace_id: "ws_1", provider: "telegram", limit: 5 });
      await opus.accounts.retrieve("acct_1");
      await opus.accounts.link("acct_1", { ref: "summer_sale" });
      await opus.accounts.update("acct_1", { conversions_dataset_id: "1234567890" });
      await opus.accounts.disconnect("acct_1");
      await opus.accounts.connectTelegram({ workspace_id: "ws_1", bot_token: "123:abc" });
      await opus.accounts.retrieveMessagingProfile("acct_1");
      await opus.accounts.updateMessagingProfile("acct_1", { commands: [{ command: "start", description: "Start" }] });
      await opus.connect.sessions.create({ providers: ["facebook"], redirect_url: "https://example.com/done" });
      await opus.connect.sessions.retrieve("cs_1");
      await opus.accounts.connectLine({ workspace_id: "ws_1", channel_id: "2001234567", channel_secret: "0".repeat(32) });
      await opus.accounts.connectViber({ workspace_id: "ws_1", auth_token: "4453b6ac12345678-e02c5f12174805f9" });
      await opus.accounts.connectTeams({ workspace_id: "ws_1", app_id: "app", app_password: "secret", tenant_id: "tenant" });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/accounts?workspace_id=ws_1&provider=telegram&limit=5",
      "GET /v1/accounts/acct_1",
      "GET /v1/accounts/acct_1/link?ref=summer_sale",
      "PATCH /v1/accounts/acct_1",
      "DELETE /v1/accounts/acct_1",
      "POST /v1/accounts/telegram",
      "GET /v1/accounts/acct_1/messaging-profile",
      "PUT /v1/accounts/acct_1/messaging-profile",
      "POST /v1/connect/sessions",
      "GET /v1/connect/sessions/cs_1",
      "POST /v1/accounts/line",
      "POST /v1/accounts/viber",
      "POST /v1/accounts/teams",
    ]);
    expect(calls[6]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[10]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[11]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[12]!.headers.has("idempotency-key")).toBe(false);
  });

  it("sends an Idempotency-Key only where the API takes one", async () => {
    const calls = await record(async (opus) => {
      await opus.accounts.update("acct_1", { conversions_dataset_id: "1234567890" });
      await opus.accounts.disconnect("acct_1");
      await opus.accounts.connectTelegram({ workspace_id: "ws_1", bot_token: "123:abc" });
      await opus.connect.sessions.create({ providers: ["facebook"], redirect_url: "https://example.com/done" });
    });
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[1]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[2]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[3]!.headers.has("idempotency-key")).toBe(false);
    expect(JSON.parse(calls[2]!.body!)).toEqual({ workspace_id: "ws_1", bot_token: "123:abc" });
  });

  it("iterates accounts across pages with the filters kept", async () => {
    const { calls, fetch } = mockFetch(
      json(list([{ id: "acct_1" }, { id: "acct_2" }], "c_2")),
      json(list([{ id: "acct_3" }], null)),
    );
    const ids: string[] = [];
    for await (const account of client(fetch).accounts.list({ status: "active" })) ids.push(account.id);
    expect(ids).toEqual(["acct_1", "acct_2", "acct_3"]);
    expect(calls.map((c) => c.url.search)).toEqual(["?status=active", "?status=active&cursor=c_2"]);
  });

  it("maps a missing account to NotFoundError", async () => {
    const error = await failure(problem(404, "not_found"), (opus) => opus.accounts.retrieve("acct_x"));
    expect(error).toBeInstanceOf(NotFoundError);
    expect(error.code).toBe("not_found");
  });

  it("does not repeat connectTelegram after a 5xx, as it has no Idempotency-Key", async () => {
    const { calls, fetch } = mockFetch(problem(503, "unavailable"));
    const run = client(fetch, { maxRetries: 2 }).accounts.connectTelegram({ workspace_id: "ws_1", bot_token: "1:a" });
    await expect(run).rejects.toMatchObject({ status: 503 });
    expect(calls).toHaveLength(1);
  });
});

describe("automations", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.automations.create({
        name: "Price comments",
        on: "comment.received",
        match: { keywords: ["price"], posts: ["1_2"] },
        actions: [{ type: "private_reply", text: "Our prices" }, { type: "tag", tags: ["asked_price"] }],
      });
      await opus.automations.list({ status: "enabled", on: "comment.received", limit: 5 });
      await opus.automations.retrieve("aut_1");
      await opus.automations.update("aut_1", { match: { keywords: ["price", "cost"] } });
      await opus.automations.delete("aut_1");
      await opus.automations.enable("aut_1");
      await opus.automations.disable("aut_1");
      await opus.automations.test("aut_1", { sample: { account_id: "acct_1", text: "price?" } });
      await opus.automations.listRuns("aut_1", { status: "skipped" });
      await opus.automations.stats("aut_1", { since: "2026-11-01" });
      await opus.automations.listVersions("aut_1", { limit: 2 });
      await opus.accounts.retrieveAutomationSettings("acct_1");
      await opus.accounts.updateAutomationSettings("acct_1", {
        disclosure: { enabled: true, text: "This is an automated reply." },
        private_replies_per_hour: 300,
      });
      await opus.automations.redeemReplyGrant("autrun_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/automations",
      "GET /v1/automations?status=enabled&on=comment.received&limit=5",
      "GET /v1/automations/aut_1",
      "PATCH /v1/automations/aut_1",
      "DELETE /v1/automations/aut_1",
      "POST /v1/automations/aut_1/enable",
      "POST /v1/automations/aut_1/disable",
      "POST /v1/automations/aut_1/test",
      "GET /v1/automations/aut_1/runs?status=skipped",
      "GET /v1/automations/aut_1/stats?since=2026-11-01",
      "GET /v1/automations/aut_1/versions?limit=2",
      "GET /v1/accounts/acct_1/automation-settings",
      "PUT /v1/accounts/acct_1/automation-settings",
      "POST /v1/automation-runs/autrun_1/reply-tokens",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toMatchObject({ on: "comment.received", match: { keywords: ["price"] } });
    expect(JSON.parse(calls[7]!.body!)).toEqual({ sample: { account_id: "acct_1", text: "price?" } });
    expect(JSON.parse(calls[12]!.body!)).toEqual({
      disclosure: { enabled: true, text: "This is an automated reply." },
      private_replies_per_hour: 300,
    });
  });

  it("sends an Idempotency-Key on the writes and none on the dry run", async () => {
    const calls = await record(async (opus) => {
      await opus.automations.create({ name: "n", on: "message.received", actions: [{ type: "notify" }] });
      await opus.automations.update("aut_1", { name: "m" });
      await opus.automations.delete("aut_1");
      await opus.automations.enable("aut_1");
      await opus.automations.disable("aut_1");
      await opus.accounts.updateAutomationSettings("acct_1", {});
      await opus.automations.test("aut_1", { event_id: "evt_1" });
      await opus.automations.retrieve("aut_1");
    });
    for (const call of calls.slice(0, 6)) expect(call.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[6]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[7]!.headers.has("idempotency-key")).toBe(false);
  });

  it("iterates the runs of a rule across pages on the same path", async () => {
    const { calls, fetch } = mockFetch(
      json(list([{ id: "autrun_1" }, { id: "autrun_2" }], "c_2")),
      json(list([{ id: "autrun_3" }], null)),
    );
    const ids: string[] = [];
    for await (const run of client(fetch).automations.listRuns("aut_1", { status: "matched" })) ids.push(run.id);
    expect(ids).toEqual(["autrun_1", "autrun_2", "autrun_3"]);
    expect(calls.map(line)).toEqual([
      "GET /v1/automations/aut_1/runs?status=matched",
      "GET /v1/automations/aut_1/runs?status=matched&cursor=c_2",
    ]);
  });

  it("maps a missing rule to NotFoundError", async () => {
    const error = await failure(problem(404, "not_found"), (opus) => opus.automations.retrieve("aut_x"));
    expect(error).toBeInstanceOf(NotFoundError);
  });
});

describe("conversations and messages", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.conversations.list({ account_id: "acct_1", sort: "last_message_at" });
      await opus.conversations.retrieve("conv_1");
      await opus.conversations.markRead("conv_1");
      await opus.messages.list("conv_1", { limit: 20 });
      await opus.messages.retrieve("msg_1");
      await opus.messages.send("conv_1", { text: "hi" });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/conversations?account_id=acct_1&sort=last_message_at",
      "GET /v1/conversations/conv_1",
      "POST /v1/conversations/conv_1/read",
      "GET /v1/conversations/conv_1/messages?limit=20",
      "GET /v1/messages/msg_1",
      "POST /v1/conversations/conv_1/messages",
    ]);
    expect(calls[2]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[5]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(JSON.parse(calls[5]!.body!)).toEqual({ text: "hi" });
  });

  it("maps the unified send, the context and the contacts to their operations", async () => {
    const calls = await record(async (opus) => {
      await opus.messages.create({ channel: "sms", to: "+97699112233", text: "hi", wait: 5 });
      await opus.messages.create({
        conversation: "conv_1",
        text: "hi",
        channel_data: { channel: "messenger", human_agent: true },
      });
      await opus.conversations.context("conv_1", { messages: 10 });
      await opus.contacts.list({ phone: "+97699112233" });
      await opus.contacts.retrieve("ct_1");
      await opus.contacts.update("ct_1", { metadata: { crm: "1" } });
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/messages?wait=5",
      "POST /v1/messages",
      "GET /v1/conversations/conv_1/context?messages=10",
      "GET /v1/contacts?phone=%2B97699112233",
      "GET /v1/contacts/ct_1",
      "PATCH /v1/contacts/ct_1",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ channel: "sms", to: "+97699112233", text: "hi" });
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(JSON.parse(calls[1]!.body!)).toEqual({
      conversation: "conv_1",
      text: "hi",
      channel_data: { channel: "messenger", human_agent: true },
    });
    expect(calls[5]!.headers.get("idempotency-key")).toMatch(KEY);
  });

  it("pages the messages of a conversation on the same path", async () => {
    const { calls, fetch } = mockFetch(json(list([{ id: "msg_1" }], "c_2")), json(list([{ id: "msg_2" }], null)));
    const ids: string[] = [];
    for await (const message of client(fetch).messages.list("conv_1", { limit: 1 })) ids.push(message.id);
    expect(ids).toEqual(["msg_1", "msg_2"]);
    expect(calls.map(line)).toEqual([
      "GET /v1/conversations/conv_1/messages?limit=1",
      "GET /v1/conversations/conv_1/messages?limit=1&cursor=c_2",
    ]);
  });

  it("maps a closed window to UnprocessableEntityError with its details", async () => {
    const error = await failure(
      problem(422, "outside_window", { details: { allowed: ["template"] } }),
      (opus) => opus.messages.send("conv_1", { text: "hi" }),
    );
    expect(error).toBeInstanceOf(UnprocessableEntityError);
    expect(error.code).toBe("outside_window");
    expect(error.details).toEqual({ allowed: ["template"] });
  });

  it("uses the caller's Idempotency-Key", async () => {
    const calls = await record((opus) => opus.messages.send("conv_1", { text: "hi" }, { idempotencyKey: "order-7" }));
    expect(calls[0]!.headers.get("idempotency-key")).toBe("order-7");
  });
});

describe("posts and comments", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.posts.create({ account_ids: ["acct_1"], text: "Hello" });
      await opus.posts.retrieve("post_1");
      await opus.posts.list({ status: "scheduled" });
      await opus.posts.update("post_1", { text: "Hello again" });
      await opus.posts.delete("post_1");
      await opus.comments.list({ post_provider_id: "1789", include_hidden: true });
      await opus.comments.retrieve("cmt_1");
      await opus.comments.reply("cmt_1", { text: "Thanks" });
      await opus.comments.privateReply("cmt_1", { text: "Details in private" });
      await opus.comments.hide("cmt_1");
      await opus.comments.unhide("cmt_1");
      await opus.comments.delete("cmt_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/posts",
      "GET /v1/posts/post_1",
      "GET /v1/posts?status=scheduled",
      "PATCH /v1/posts/post_1",
      "DELETE /v1/posts/post_1",
      "GET /v1/comments?post_provider_id=1789&include_hidden=true",
      "GET /v1/comments/cmt_1",
      "POST /v1/comments/cmt_1/replies",
      "POST /v1/comments/cmt_1/private-reply",
      "POST /v1/comments/cmt_1/hide",
      "POST /v1/comments/cmt_1/unhide",
      "DELETE /v1/comments/cmt_1",
    ]);
    for (const call of calls.filter((c) => c.method !== "GET")) {
      expect(call.headers.get("idempotency-key"), line(call)).toMatch(KEY);
    }
    expect(JSON.parse(calls[7]!.body!)).toEqual({ text: "Thanks" });
  });

  it("resolves posts.create with the post group of the 202", async () => {
    const group = { id: "pg_1", object: "post_group", posts: [{ id: "post_1", status: "scheduled" }] };
    const { fetch } = mockFetch(json(group, 202));
    const { data, response } = await client(fetch).posts.create({ account_ids: ["acct_1"], text: "Hello" }).withResponse();
    expect(response.status).toBe(202);
    expect(data.posts[0]!.status).toBe("scheduled");
  });

  it("pages posts and comments", async () => {
    const pages = () => mockFetch(json(list([{ id: "a" }], "c_2")), json(list([{ id: "b" }], null)));
    const posts = pages();
    const comments = pages();
    const ids: string[] = [];
    for await (const post of client(posts.fetch).posts.list()) ids.push(post.id);
    for await (const comment of client(comments.fetch).comments.list({ account_id: "acct_1" })) ids.push(comment.id);
    expect(ids).toEqual(["a", "b", "a", "b"]);
    expect(posts.calls[1]!.url.search).toBe("?cursor=c_2");
    expect(comments.calls[1]!.url.search).toBe("?account_id=acct_1&cursor=c_2");
  });

  it("maps the daily post cap to RateLimitError and an inactive account to ConflictError", async () => {
    const capped = await failure(problem(429, "daily_cap_exceeded", { retry_after: 3600 }), (opus) =>
      opus.posts.create({ account_ids: ["acct_1"], text: "Hello" }),
    );
    expect(capped).toBeInstanceOf(RateLimitError);
    expect(capped.retryAfter).toBe(3600);
    const inactive = await failure(problem(409, "account_not_active"), (opus) =>
      opus.comments.reply("cmt_1", { text: "Thanks" }),
    );
    expect(inactive).toBeInstanceOf(ConflictError);
    expect(inactive.code).toBe("account_not_active");
  });
});

describe("sms", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.sms.messages.send({ to: "+97699112233", text: "Your code is 4821", category: "otp" });
      await opus.sms.messages.retrieve("sms_1");
      await opus.sms.messages.list({ status: "failed", to: "97699112233" });
      await opus.sms.estimate({ to: "+97699112233", text: "Your code is 4821" });
      await opus.sms.senders.list();
      await opus.sms.optOuts.add({ phone: "+97699112233" });
      await opus.sms.optOuts.list({ limit: 10 });
      await opus.sms.optOuts.remove("smsopt_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/sms/messages",
      "GET /v1/sms/messages/sms_1",
      "GET /v1/sms/messages?status=failed&to=97699112233",
      "POST /v1/sms/estimate",
      "GET /v1/sms/senders",
      "POST /v1/sms/opt-outs",
      "GET /v1/sms/opt-outs?limit=10",
      "DELETE /v1/sms/opt-outs/smsopt_1",
    ]);
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[3]!.headers.has("idempotency-key")).toBe(false);
    expect(calls[5]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[7]!.headers.get("idempotency-key")).toMatch(KEY);
  });

  it("pages SMS messages and opt-outs", async () => {
    const { calls, fetch } = mockFetch(json(list([{ id: "sms_1" }], "c_2")), json(list([{ id: "sms_2" }], null)));
    const ids: string[] = [];
    for await (const message of client(fetch).sms.messages.list({ status: "sent" })) ids.push(message.id);
    expect(ids).toEqual(["sms_1", "sms_2"]);
    expect(calls[1]!.url.search).toBe("?status=sent&cursor=c_2");
  });

  it("maps quiet hours to UnprocessableEntityError with details", async () => {
    const error = await failure(
      problem(422, "quiet_hours", { details: { next_allowed_at: "2026-11-14T00:00:00Z" } }),
      (opus) => opus.sms.messages.send({ to: "+97699112233", text: "Sale", category: "marketing" }),
    );
    expect(error).toBeInstanceOf(UnprocessableEntityError);
    expect(error.details?.next_allowed_at).toBe("2026-11-14T00:00:00Z");
  });
});

describe("test mode", () => {
  it("maps the test helpers and the sandbox claim to their operations", async () => {
    const calls = await record(async (opus) => {
      await opus.testHelpers.simulateMessage({ account_id: "acct_1", from: "15550001100", text: "hi" });
      await opus.testHelpers.simulateComment({ account_id: "acct_1", text: "How much?" });
      await opus.testHelpers.simulateLead({ account_id: "acct_1", fields: [{ name: "email", values: ["a@b.co"] }] });
      await opus.testHelpers.disconnectAccount("acct_1");
      await opus.testHelpers.reconnectAccount("acct_1");
      await opus.sandbox.claim({ claim_token: "opus_claim_1" });
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/test_helpers/messages",
      "POST /v1/test_helpers/comments",
      "POST /v1/test_helpers/leads",
      "POST /v1/test_helpers/accounts/acct_1/disconnect",
      "POST /v1/test_helpers/accounts/acct_1/reconnect",
      "POST /v1/sandbox/claim",
    ]);
    for (const call of calls.slice(0, 5)) expect(call.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[5]!.headers.has("idempotency-key")).toBe(false);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ account_id: "acct_1", from: "15550001100", text: "hi" });
  });

  it("surfaces test_mode_required with its code and status", async () => {
    const error = await failure(problem(403, "test_mode_required"), (opus) =>
      opus.testHelpers.simulateMessage({ account_id: "acct_1", text: "hi" }),
    );
    expect(error.code).toBe("test_mode_required");
    expect(error.status).toBe(403);
  });
});
