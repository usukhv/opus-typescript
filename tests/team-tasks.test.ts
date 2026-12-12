import { describe, expect, it } from "vitest";

import { PermissionDeniedError, type Opus, type OpusError } from "../src/index.js";
import { client, json, list, mockFetch, problem, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

async function record(run: (opus: Opus) => Promise<unknown>): Promise<RecordedCall[]> {
  const { calls, fetch } = mockFetch(json(list([], null)));
  await run(client(fetch));
  return calls;
}

function expectIdempotency(calls: RecordedCall[]) {
  for (const call of calls) {
    expect(call.headers.has("idempotency-key"), line(call)).toBe(call.method !== "GET");
    if (call.method !== "GET") expect(call.headers.get("idempotency-key")).toMatch(KEY);
  }
}

describe("AI employees", () => {
  it("maps employment to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.ai.agents.employ("agt_1", { action: "pause" });
    });
    expect(calls.map(line)).toEqual(["POST /v1/ai/agents/agt_1/employment"]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ action: "pause" });
    expectIdempotency(calls);
  });
});

describe("agent memory", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.ai.memories.create({ body: "The warehouse closes at 17:00 on Saturdays." });
      await opus.ai.memories.list({ status: "proposed", agent_id: "agt_1" });
      await opus.ai.memories.retrieve("mem_1");
      await opus.ai.memories.update("mem_1", { expires_at: null });
      await opus.ai.memories.decide("mem_1", { decision: "pin" });
      await opus.ai.memories.delete("mem_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/ai/memories",
      "GET /v1/ai/memories?status=proposed&agent_id=agt_1",
      "GET /v1/ai/memories/mem_1",
      "PATCH /v1/ai/memories/mem_1",
      "POST /v1/ai/memories/mem_1/decide",
      "DELETE /v1/ai/memories/mem_1",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ body: "The warehouse closes at 17:00 on Saturdays." });
    expect(JSON.parse(calls[3]!.body!)).toEqual({ expires_at: null });
    expect(JSON.parse(calls[4]!.body!)).toEqual({ decision: "pin" });
    expectIdempotency(calls);
  });
});

describe("team reactions, read markers and digests", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.team.messages.addReaction("tmsg_1", { name: "done" });
      await opus.team.messages.removeReaction("tmsg_1", "done");
      await opus.team.channels.markRead("tch_1", { message_id: "tmsg_1" });
      await opus.team.channels.markRead("tch_1");
      await opus.team.digestSubscriptions.create({
        workspace_id: "ws_1",
        local_time: "08:30",
        timezone: "Asia/Ulaanbaatar",
        channels: ["team_dm", "email"],
      });
      await opus.team.digestSubscriptions.list({ workspace_id: "ws_1" });
      await opus.team.digestSubscriptions.retrieve("dsub_1");
      await opus.team.digestSubscriptions.update("dsub_1", { agent_id: null });
      await opus.team.digestSubscriptions.delete("dsub_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/team/messages/tmsg_1/reactions",
      "DELETE /v1/team/messages/tmsg_1/reactions/done",
      "POST /v1/team/channels/tch_1/read",
      "POST /v1/team/channels/tch_1/read",
      "POST /v1/team/digest_subscriptions",
      "GET /v1/team/digest_subscriptions?workspace_id=ws_1",
      "GET /v1/team/digest_subscriptions/dsub_1",
      "PATCH /v1/team/digest_subscriptions/dsub_1",
      "DELETE /v1/team/digest_subscriptions/dsub_1",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ name: "done" });
    expect(JSON.parse(calls[2]!.body!)).toEqual({ message_id: "tmsg_1" });
    expect(JSON.parse(calls[3]!.body!)).toEqual({});
    expect(JSON.parse(calls[4]!.body!)).toEqual({
      workspace_id: "ws_1",
      local_time: "08:30",
      timezone: "Asia/Ulaanbaatar",
      channels: ["team_dm", "email"],
    });
    expect(JSON.parse(calls[7]!.body!)).toEqual({ agent_id: null });
    expectIdempotency(calls);
  });
});

describe("hosted agent schedules and suggestions", () => {
  it("maps every method to its operation", async () => {
    const target = { type: "segment" as const, segment_id: "seg_1" };
    const calls = await record(async (opus) => {
      await opus.ai.agents.createSchedule("agt_1", {
        cron: "0 9 * * 1",
        timezone: "Asia/Ulaanbaatar",
        target,
        prompt: "Remind them of the open order.",
      });
      await opus.ai.agents.listSchedules("agt_1", { limit: 5 });
      await opus.ai.agentSchedules.retrieve("agsch_1");
      await opus.ai.agentSchedules.update("agsch_1", { enabled: false });
      await opus.ai.agentSchedules.delete("agsch_1");
      await opus.ai.agents.listSuggestions("agt_1", { status: "open" });
      await opus.ai.agentSuggestions.retrieve("agsug_1");
      await opus.ai.agentSuggestions.accept("agsug_1", { eval_id: "agteval_1" });
      await opus.ai.agentSuggestions.accept("agsug_1");
      await opus.ai.agentSuggestions.dismiss("agsug_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/ai/agents/agt_1/schedules",
      "GET /v1/ai/agents/agt_1/schedules?limit=5",
      "GET /v1/ai/agent_schedules/agsch_1",
      "PATCH /v1/ai/agent_schedules/agsch_1",
      "DELETE /v1/ai/agent_schedules/agsch_1",
      "GET /v1/ai/agents/agt_1/suggestions?status=open",
      "GET /v1/ai/agent_suggestions/agsug_1",
      "POST /v1/ai/agent_suggestions/agsug_1/accept",
      "POST /v1/ai/agent_suggestions/agsug_1/accept",
      "POST /v1/ai/agent_suggestions/agsug_1/dismiss",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({
      cron: "0 9 * * 1",
      timezone: "Asia/Ulaanbaatar",
      target,
      prompt: "Remind them of the open order.",
    });
    expect(JSON.parse(calls[3]!.body!)).toEqual({ enabled: false });
    expect(JSON.parse(calls[7]!.body!)).toEqual({ eval_id: "agteval_1" });
    expect(JSON.parse(calls[8]!.body!)).toEqual({});
    expectIdempotency(calls);
  });
});

describe("contact notes and deletion", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.contacts.listNotes("ct_1", { limit: 10 });
      await opus.contacts.createNote("ct_1", { body: "Prefers a call after 6 pm.", trusted: false });
      await opus.contacts.deleteNote("ct_1", "cnote_1");
      await opus.contacts.delete("ct_1");
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/contacts/ct_1/notes?limit=10",
      "POST /v1/contacts/ct_1/notes",
      "DELETE /v1/contacts/ct_1/notes/cnote_1",
      "DELETE /v1/contacts/ct_1",
    ]);
    expect(JSON.parse(calls[1]!.body!)).toEqual({ body: "Prefers a call after 6 pm.", trusted: false });
    expectIdempotency(calls);
  });
});

describe("notification routes", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.notificationRoutes.create({ account_id: "acct_1", channel_ref: "C0123", kinds: ["approval"] });
      await opus.notificationRoutes.list({ workspace_id: "ws_1", account_id: "acct_1" });
      await opus.notificationRoutes.retrieve("nroute_1");
      await opus.notificationRoutes.update("nroute_1", { agent_ids: null });
      await opus.notificationRoutes.delete("nroute_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/notification_routes",
      "GET /v1/notification_routes?workspace_id=ws_1&account_id=acct_1",
      "GET /v1/notification_routes/nroute_1",
      "PATCH /v1/notification_routes/nroute_1",
      "DELETE /v1/notification_routes/nroute_1",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ account_id: "acct_1", channel_ref: "C0123", kinds: ["approval"] });
    expect(JSON.parse(calls[3]!.body!)).toEqual({ agent_ids: null });
    expectIdempotency(calls);
  });
});

describe("team chat", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.team.members.list({ workspace_id: "ws_1" });
      await opus.team.channels.create({ workspace_id: "ws_1", kind: "public", name: "support" });
      await opus.team.channels.list({ kind: "dm", include_archived: true });
      await opus.team.channels.retrieve("tch_1");
      await opus.team.channels.update("tch_1", { topic: "" });
      await opus.team.channels.listMembers("tch_1");
      await opus.team.channels.addMember("tch_1", { member: "agt_1" });
      await opus.team.channels.removeMember("tch_1", "usr_1");
      await opus.team.messages.create("tch_1", { text: "<@agt_1> can you check order 1042?" });
      await opus.team.messages.list("tch_1", { limit: 20 });
      await opus.team.messages.retrieve("tmsg_1");
      await opus.team.messages.update("tmsg_1", { text: "Order 1043, sorry." });
      await opus.team.messages.delete("tmsg_1");
      await opus.team.messages.listReplies("tmsg_1");
      await opus.team.messages.choose("tmsg_1", { option: 1 });
      await opus.team.mentions.list({ mentioned: "agt_1" });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/team/members?workspace_id=ws_1",
      "POST /v1/team/channels",
      "GET /v1/team/channels?kind=dm&include_archived=true",
      "GET /v1/team/channels/tch_1",
      "PATCH /v1/team/channels/tch_1",
      "GET /v1/team/channels/tch_1/members",
      "POST /v1/team/channels/tch_1/members",
      "DELETE /v1/team/channels/tch_1/members/usr_1",
      "POST /v1/team/channels/tch_1/messages",
      "GET /v1/team/channels/tch_1/messages?limit=20",
      "GET /v1/team/messages/tmsg_1",
      "PATCH /v1/team/messages/tmsg_1",
      "DELETE /v1/team/messages/tmsg_1",
      "GET /v1/team/messages/tmsg_1/replies",
      "POST /v1/team/messages/tmsg_1/choose",
      "GET /v1/team/mentions?mentioned=agt_1",
    ]);
    expect(JSON.parse(calls[14]!.body!)).toEqual({ option: 1 });
    expect(JSON.parse(calls[1]!.body!)).toEqual({ workspace_id: "ws_1", kind: "public", name: "support" });
    expect(JSON.parse(calls[6]!.body!)).toEqual({ member: "agt_1" });
    expect(JSON.parse(calls[8]!.body!)).toEqual({ text: "<@agt_1> can you check order 1042?" });
    expectIdempotency(calls);
  });

  it("raises someone else's message as permission denied", async () => {
    const { fetch } = mockFetch(problem(403, "insufficient_scope", { reason: "not_author" }));
    let error: OpusError | undefined;
    try {
      await client(fetch, { maxRetries: 0 }).team.messages.update("tmsg_1", { text: "x" });
    } catch (e) {
      error = e as OpusError;
    }
    expect(error).toBeInstanceOf(PermissionDeniedError);
  });
});

describe("task board", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.tasks.create({
        workspace_id: "ws_1",
        title: "Refund order 1042",
        source: { type: "conversation", id: "conv_1" },
      });
      await opus.tasks.list({ state_category: "todo", closed: false, assignee: "agt_1" });
      await opus.tasks.retrieve("task_1");
      await opus.tasks.update("task_1", { assignee: null, state_category: "done" });
      await opus.tasks.delete("task_1");
      await opus.tasks.merge("task_1", { into: "task_2" });
      await opus.tasks.listComments("task_1");
      await opus.tasks.addComment("task_1", { text: "<@usr_1> refunded." });
      await opus.tasks.listActivity("task_1", { limit: 50 });
      await opus.taskStates.list({ workspace_id: "ws_1" });
      await opus.taskStates.create({ workspace_id: "ws_1", name: "Waiting", category: "in_progress" });
      await opus.taskStates.update("tst_1", { position: 2 });
      await opus.taskStates.delete("tst_1");
    });
    expect(calls.map(line)).toEqual([
      "POST /v1/tasks",
      "GET /v1/tasks?state_category=todo&closed=false&assignee=agt_1",
      "GET /v1/tasks/task_1",
      "PATCH /v1/tasks/task_1",
      "DELETE /v1/tasks/task_1",
      "POST /v1/tasks/task_1/merge",
      "GET /v1/tasks/task_1/comments",
      "POST /v1/tasks/task_1/comments",
      "GET /v1/tasks/task_1/activity?limit=50",
      "GET /v1/task_states?workspace_id=ws_1",
      "POST /v1/task_states",
      "PATCH /v1/task_states/tst_1",
      "DELETE /v1/task_states/tst_1",
    ]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({
      workspace_id: "ws_1",
      title: "Refund order 1042",
      source: { type: "conversation", id: "conv_1" },
    });
    expect(JSON.parse(calls[3]!.body!)).toEqual({ assignee: null, state_category: "done" });
    expect(JSON.parse(calls[5]!.body!)).toEqual({ into: "task_2" });
    expectIdempotency(calls);
  });
});
