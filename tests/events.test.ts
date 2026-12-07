import { describe, expect, it } from "vitest";

import { client, json, list, mockFetch, type RecordedCall } from "./helpers.js";

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

describe("events and webhook endpoint edits", () => {
  it("maps every method to its operation", async () => {
    const { calls, fetch } = mockFetch(json(list([], null)));
    const opus = client(fetch);
    await opus.events.list({ type: "message.received", limit: 10 });
    await opus.events.retrieve("evt_1");
    await opus.webhooks.endpoints.update("we_1", { description: "orders" });
    await opus.webhooks.endpoints.rotateSecret("we_1", { overlap_seconds: 3600 });
    await opus.webhooks.endpoints.rotateSecret("we_1");

    expect(calls.map(line)).toEqual([
      "GET /v1/events?type=message.received&limit=10",
      "GET /v1/events/evt_1",
      "PATCH /v1/webhooks/endpoints/we_1",
      "POST /v1/webhooks/endpoints/we_1/rotate-secret",
      "POST /v1/webhooks/endpoints/we_1/rotate-secret",
    ]);
    expect(calls[2]?.headers.get("idempotency-key")).toBeTruthy();
    expect(calls[3]?.headers.get("idempotency-key")).toBeNull();
  });

  it("stops paging the event log at the last page although it carries a cursor", async () => {
    const { calls, fetch } = mockFetch(json({ object: "list", data: [{ id: "evt_1" }], has_more: false, next_cursor: "cur_1" }));
    const ids: string[] = [];
    for await (const event of client(fetch).events.list()) ids.push(event.id);
    expect(ids).toEqual(["evt_1"]);
    expect(calls).toHaveLength(1);
  });
});

describe("analytics", () => {
  it("maps every method to its operation", async () => {
    const { calls, fetch } = mockFetch(json({}));
    const opus = client(fetch);
    await opus.analytics.summary({ since: "2026-11-12", until: "2026-11-13", granularity: "hour" });
    await opus.analytics.summary();
    await opus.analytics.requests({ group_by: "api_key", api_key_id: "key_1", workspace_id: "ws_1" });
    await opus.analytics.messages({ channel: "telegram", granularity: "day" });
    await opus.webhooks.endpoints.stats("we_1", { since: "2026-11-01", granularity: "day" });
    await opus.webhooks.endpoints.stats("we_1");
    await opus.analytics.summary({ api_key_id: "key_1" });
    await opus.analytics.requests({ group_by: "error_code" });
    await opus.analytics.webhooks({ since: "2026-11-07", granularity: "day" });
    await opus.analytics.webhooks();
    await opus.analytics.automations({ group_by: "automation", automation_id: "aut_1" });
    await opus.analytics.broadcasts({ group_by: "broadcast", broadcast_id: "bcast_1", channel: "telegram" });

    expect(calls.map(line)).toEqual([
      "GET /v1/analytics/summary?since=2026-11-12&until=2026-11-13&granularity=hour",
      "GET /v1/analytics/summary",
      "GET /v1/analytics/requests?group_by=api_key&api_key_id=key_1&workspace_id=ws_1",
      "GET /v1/analytics/messages?channel=telegram&granularity=day",
      "GET /v1/webhooks/endpoints/we_1/stats?since=2026-11-01&granularity=day",
      "GET /v1/webhooks/endpoints/we_1/stats",
      "GET /v1/analytics/summary?api_key_id=key_1",
      "GET /v1/analytics/requests?group_by=error_code",
      "GET /v1/analytics/webhooks?since=2026-11-07&granularity=day",
      "GET /v1/analytics/webhooks",
      "GET /v1/analytics/automations?group_by=automation&automation_id=aut_1",
      "GET /v1/analytics/broadcasts?group_by=broadcast&broadcast_id=bcast_1&channel=telegram",
    ]);
  });

  it("returns the buckets with the range they cover", async () => {
    const body = {
      object: "list",
      data: [{ object: "analytics_request_bucket", start_at: "2026-11-13T08:00:00Z", requests: 3 }],
      has_more: false,
      next_cursor: null,
      granularity: "hour",
    };
    const { fetch } = mockFetch(json(body));
    const page = await client(fetch).analytics.requests();
    expect(page.data[0]?.requests).toBe(3);
    expect(page.granularity).toBe("hour");
  });
});

describe("api key presets", () => {
  it("lists the presets and creates a key from one", async () => {
    const preset = { id: "triage", object: "api_key_preset", scopes: ["inbox:read"], message_mode: "suggest" };
    const { calls, fetch } = mockFetch(json(list([preset], null)));
    const opus = client(fetch);
    const presets = await opus.apiKeys.presets();
    await opus.apiKeys.create({ preset: "responder", account_ids: ["acct_1"] });

    expect(calls.map(line)).toEqual(["GET /v1/api-keys/presets", "POST /v1/api-keys"]);
    expect(presets.data[0]?.id).toBe("triage");
    expect(JSON.parse(calls[1]!.body!)).toEqual({ preset: "responder", account_ids: ["acct_1"] });
  });
});

describe("path parameters", () => {
  it("rejects dot segments, which URL parsing would resolve to another path", () => {
    const { calls, fetch } = mockFetch(json({}));
    const opus = client(fetch);
    expect(() => opus.events.retrieve("..")).toThrow(TypeError);
    expect(() => opus.events.retrieve(".")).toThrow(TypeError);
    expect(calls).toHaveLength(0);
  });
});

describe("conversation metadata and Threads reply jobs", () => {
  it("maps the methods to their operations", async () => {
    const { calls, fetch } = mockFetch(json({}));
    const opus = client(fetch);
    await opus.conversations.update("conv_1", { metadata: { order_id: "A-1" } });
    await opus.meta.threads.retrieveReplyJob("acct_1", "trj_1");
    expect(calls.map(line)).toEqual(["PATCH /v1/conversations/conv_1", "GET /v1/accounts/acct_1/threads/reply-jobs/trj_1"]);
    expect(JSON.parse(calls[0]!.body!)).toEqual({ metadata: { order_id: "A-1" } });
  });
});
