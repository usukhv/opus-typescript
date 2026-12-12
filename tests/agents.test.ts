import { describe, expect, it } from "vitest";

import { ConflictError, PermissionDeniedError, RateLimitError, type Opus, type OpusError } from "../src/index.js";
import { client, json, list, mockFetch, problem, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;
const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

async function record(run: (opus: Opus) => Promise<unknown>): Promise<RecordedCall[]> {
  const { calls, fetch } = mockFetch(json(list([], null)));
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

describe("agent primitives", () => {
  it("maps handoff, drafts, reply tokens and the kill switch to their operations", async () => {
    const calls = await record(async (opus) => {
      await opus.conversations.handoff("conv_1", { reason: "asks for a person", assignee: "ops-1" });
      await opus.conversations.resume("conv_1", { assignee: "key_1" });
      await opus.messages.approve("msg_1", { text: "Edited", wait: 5 });
      await opus.messages.reject("msg_1", { reason: "no" });
      await opus.replyTokens.create("conv_1", { expires_in: 600 });
      await opus.replyTokens.revoke("key_2");
      await opus.agents.retrieve();
      await opus.agents.pause({ reason: "loops" });
      await opus.agents.resume();
      await opus.messages.create({ conversation: "conv_1", text: "Draft", mode: "suggest" });
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/conversations/conv_1/handoff",
      "POST /v1/conversations/conv_1/resume",
      "POST /v1/messages/msg_1/approve?wait=5",
      "POST /v1/messages/msg_1/reject",
      "POST /v1/conversations/conv_1/reply-tokens",
      "DELETE /v1/reply-tokens/key_2",
      "GET /v1/agents",
      "POST /v1/agents/pause",
      "POST /v1/agents/resume",
      "POST /v1/messages",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ reason: "asks for a person", assignee: "ops-1" });
    expect(JSON.parse(calls[2]!.body!)).toEqual({ text: "Edited" });
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[4]!.headers.get("idempotency-key")).toBeNull();
    expect(JSON.parse(calls[9]!.body!)).toEqual({ conversation: "conv_1", text: "Draft", mode: "suggest" });
  });

  it("maps the conversation outcome, workspace rules and outcome analytics to their operations", async () => {
    const calls = await record(async (opus) => {
      await opus.conversations.outcome("conv_1");
      await opus.conversations.resolve("conv_1", { note: "answered" });
      await opus.conversations.reopen("conv_1");
      await opus.workspaces.update("ws_1", { outcome_rules: { resolve_after_hours: 24 } });
      await opus.analytics.outcomes({ granularity: "day" });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/conversations/conv_1/outcome",
      "POST /v1/conversations/conv_1/resolve",
      "POST /v1/conversations/conv_1/reopen",
      "PATCH /v1/workspaces/ws_1",
      "GET /v1/analytics/outcomes?granularity=day",
    ]);
    expect(JSON.parse(calls[1]!.body!)).toEqual({ note: "answered" });
    expect(calls[1]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[2]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(JSON.parse(calls[3]!.body!)).toEqual({ outcome_rules: { resolve_after_hours: 24 } });
  });

  it("maps one-time codes to their operations", async () => {
    const calls = await record(async (opus) => {
      await opus.sms.otp.send({ to: "+97699112233", length: 6 });
      await opus.sms.otp.verify({ id: "otp_1", code: "123456" });
    });
    expect(calls.map(line)).toEqual(["POST /v1/sms/otp", "POST /v1/sms/otp/verify"]);
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[1]!.headers.get("idempotency-key")).toBeNull();
    expect(JSON.parse(calls[1]!.body!)).toEqual({ id: "otp_1", code: "123456" });
  });

  it("surfaces the agent refusals with their codes", async () => {
    const handedOff = await failure(problem(409, "conversation_handed_off"), (opus) =>
      opus.messages.create({ conversation: "conv_1", text: "hi" }),
    );
    const paused = await failure(problem(403, "agents_paused"), (opus) =>
      opus.messages.create({ conversation: "conv_1", text: "hi" }),
    );
    const capped = await failure(problem(429, "conversation_cap_exceeded"), (opus) =>
      opus.messages.create({ conversation: "conv_1", text: "hi" }),
    );
    expect(handedOff).toBeInstanceOf(ConflictError);
    expect(handedOff.code).toBe("conversation_handed_off");
    expect(paused).toBeInstanceOf(PermissionDeniedError);
    expect(paused.code).toBe("agents_paused");
    expect(capped).toBeInstanceOf(RateLimitError);
  });
});
