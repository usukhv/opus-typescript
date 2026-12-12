import { describe, expect, it } from "vitest";

import { ConflictError, type Opus, type OpusError } from "../src/index.js";
import { client, json, list, mockFetch, problem, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

async function record(run: (opus: Opus) => Promise<unknown>): Promise<RecordedCall[]> {
  const { calls, fetch } = mockFetch(json(list([], null)));
  await run(client(fetch));
  return calls;
}

describe("approvals", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.approvals.list({ status: "pending", kind: "message_draft", limit: 5 });
      await opus.approvals.retrieve("apr_1");
      await opus.approvals.approve("apr_1", { edited_text: "Thanks, it ships tomorrow." });
      await opus.approvals.approve("apr_1");
      await opus.approvals.reject("apr_1", { note: "The price is wrong." });
      await opus.ai.agents.approvalStats("agt_1", { threshold: 0.6 });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/approvals?status=pending&kind=message_draft&limit=5",
      "GET /v1/approvals/apr_1",
      "POST /v1/approvals/apr_1/approve",
      "POST /v1/approvals/apr_1/approve",
      "POST /v1/approvals/apr_1/reject",
      "GET /v1/ai/agents/agt_1/approval_stats?threshold=0.6",
    ]);
    expect(JSON.parse(calls[2]!.body!)).toEqual({ edited_text: "Thanks, it ships tomorrow." });
    expect(JSON.parse(calls[3]!.body!)).toEqual({});
    expect(JSON.parse(calls[4]!.body!)).toEqual({ note: "The price is wrong." });
    for (const i of [2, 3, 4]) expect(calls[i]!.headers.get("idempotency-key")).toMatch(KEY);
    expect(calls[0]!.headers.has("idempotency-key")).toBe(false);
  });

  it("raises a decided approval as a conflict", async () => {
    const { fetch } = mockFetch(problem(409, "invalid_transition"));
    let error: OpusError | undefined;
    try {
      await client(fetch, { maxRetries: 0 }).approvals.approve("apr_1");
    } catch (e) {
      error = e as OpusError;
    }
    expect(error).toBeInstanceOf(ConflictError);
  });
});
