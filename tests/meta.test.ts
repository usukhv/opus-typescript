import { describe, expect, it } from "vitest";

import { InternalServerError, PermissionDeniedError, type Opus, type OpusError } from "../src/index.js";
import { client, json, list, mockFetch, problem, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;
const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

async function record(run: (opus: Opus) => Promise<unknown>): Promise<RecordedCall[]> {
  const { calls, fetch } = mockFetch(json(list([], null)));
  await run(client(fetch));
  return calls;
}

function expectKeysOnWrites(calls: RecordedCall[]): void {
  for (const call of calls) {
    if (call.method === "GET") expect(call.headers.has("idempotency-key"), line(call)).toBe(false);
    else expect(call.headers.get("idempotency-key"), line(call)).toMatch(KEY);
  }
}

describe("meta.leads and meta.conversions", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.meta.leads.list({ account_id: "acct_1", form_provider_id: "555" });
      await opus.meta.leads.forms.list("acct_1", { limit: 10 });
      await opus.meta.leads.forms.create("acct_1", {
        name: "Newsletter",
        questions: [],
        privacy_url: "https://example.com/privacy",
        privacy_text: "Privacy",
        follow_up_url: "https://example.com/thanks",
      });
      await opus.meta.leads.forms.listLeads("acct_1", "555");
      await opus.meta.conversions.send("conv_1", { event_name: "Purchase", value: 25000, currency: "MNT" });
      await opus.meta.conversions.linkDataset("acct_2");
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/leads?account_id=acct_1&form_provider_id=555",
      "GET /v1/accounts/acct_1/lead-forms?limit=10",
      "POST /v1/accounts/acct_1/lead-forms",
      "GET /v1/accounts/acct_1/lead-forms/555/leads",
      "POST /v1/conversations/conv_1/events",
      "POST /v1/accounts/acct_2/conversions_dataset",
    ]);
    expectKeysOnWrites(calls);
    expect(JSON.parse(calls[4]!.body!)).toEqual({ event_name: "Purchase", value: 25000, currency: "MNT" });
  });

  it("pages a platform list with the platform's cursor on the same path", async () => {
    const { calls, fetch } = mockFetch(json(list([{ provider_id: "1" }], "QVFIU.next")), json(list([{ provider_id: "2" }], null)));
    const ids: string[] = [];
    const leads = client(fetch).meta.leads.forms.listLeads("acct_1", "555", { limit: 1 });
    for await (const lead of leads) ids.push(lead.provider_id);
    expect(ids).toEqual(["1", "2"]);
    expect(calls.map(line)).toEqual([
      "GET /v1/accounts/acct_1/lead-forms/555/leads?limit=1",
      "GET /v1/accounts/acct_1/lead-forms/555/leads?limit=1&cursor=QVFIU.next",
    ]);
  });
});

describe("meta.ads", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.meta.ads.campaigns.list("acct_1");
      await opus.meta.ads.campaigns.create("acct_1", { name: "Autumn" });
      await opus.meta.ads.adSets.list("acct_1", { limit: 25 });
      await opus.meta.ads.adSets.create("acct_1", { campaign_provider_id: "1", name: "UB", daily_budget: 20000, page_provider_id: "2" });
      await opus.meta.ads.ads.list("acct_1");
      await opus.meta.ads.ads.create("acct_1", { adset_provider_id: "3", name: "Ad", page_provider_id: "2", post_provider_id: "2_9" });
      await opus.meta.ads.updateObject("acct_1", "3", { status: "paused" });
      await opus.meta.ads.insights("acct_1", { level: "campaign", date_preset: "last_30d" });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/accounts/acct_1/ads/campaigns",
      "POST /v1/accounts/acct_1/ads/campaigns",
      "GET /v1/accounts/acct_1/ads/adsets?limit=25",
      "POST /v1/accounts/acct_1/ads/adsets",
      "GET /v1/accounts/acct_1/ads/ads",
      "POST /v1/accounts/acct_1/ads/ads",
      "PATCH /v1/accounts/acct_1/ads/objects/3",
      "GET /v1/accounts/acct_1/ads/insights?level=campaign&date_preset=last_30d",
    ]);
    expectKeysOnWrites(calls);
  });

  it("pages campaigns and maps a missing permission to PermissionDeniedError", async () => {
    const { calls, fetch } = mockFetch(json(list([{ provider_id: "1" }], "abc")), json(list([{ provider_id: "2" }], null)));
    const ids: string[] = [];
    for await (const campaign of client(fetch).meta.ads.campaigns.list("acct_1")) ids.push(campaign.provider_id);
    expect(ids).toEqual(["1", "2"]);
    expect(calls[1]!.url.search).toBe("?cursor=abc");

    const denied = mockFetch(problem(403, "insufficient_scope", { details: { required_scope: "ads:write" } }));
    const error = await client(denied.fetch, { maxRetries: 0 })
      .meta.ads.campaigns.create("acct_1", { name: "Autumn" })
      .then(
        () => undefined,
        (caught: unknown) => caught as OpusError,
      );
    expect(error).toBeInstanceOf(PermissionDeniedError);
    expect(error?.details?.required_scope).toBe("ads:write");
  });
});

describe("meta.insights", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.meta.insights.account("acct_1", { metric: "reach,views", period: "day", since: "2026-11-01" });
      await opus.meta.insights.post("post_1");
      await opus.meta.insights.platformPost("acct_1", "2_9", { metric: "reach" });
      await opus.meta.insights.listPlatformPosts("acct_1", { limit: 5 });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/accounts/acct_1/insights?metric=reach%2Cviews&period=day&since=2026-11-01",
      "GET /v1/posts/post_1/insights",
      "GET /v1/accounts/acct_1/platform-posts/2_9/insights?metric=reach",
      "GET /v1/accounts/acct_1/platform-posts?limit=5",
    ]);
  });

  it("returns the metrics as one list and pages the platform posts", async () => {
    const metrics = mockFetch(json(list([{ name: "reach" }], null)));
    const result = await client(metrics.fetch).meta.insights.account("acct_1");
    expect(result.data).toHaveLength(1);
    expect(result.has_more).toBe(false);

    const posts = mockFetch(json(list([{ provider_id: "1" }], "n")), json(list([{ provider_id: "2" }], null)));
    let count = 0;
    for await (const _ of client(posts.fetch).meta.insights.listPlatformPosts("acct_1")) count += _ ? 1 : 0;
    expect(count).toBe(2);
    expect(posts.calls[1]!.url.search).toBe("?cursor=n");
  });
});

describe("meta.threads and meta.whatsapp", () => {
  it("maps every method to its operation", async () => {
    const calls = await record(async (opus) => {
      await opus.meta.threads.listReplies("acct_1", "1790", { limit: 10 });
      await opus.meta.threads.listMentions("acct_1");
      await opus.meta.threads.createReply("acct_1", "1790", { text: "Thank you" });
      await opus.meta.threads.hideReply("acct_1", "1791");
      await opus.meta.threads.unhideReply("acct_1", "1791");
      await opus.meta.whatsapp.retrievePhone("acct_2");
      await opus.meta.whatsapp.templates.list("acct_2");
      await opus.meta.whatsapp.templates.create("acct_2", {
        name: "order_ready",
        language: "en",
        category: "utility",
        components: [],
      });
      await opus.meta.whatsapp.startConversation("acct_2", {
        to: "+97699112233",
        template: { name: "order_ready", language: "en" },
      });
    });
    expect(calls.map(line)).toEqual([
      "GET /v1/accounts/acct_1/threads/1790/replies?limit=10",
      "GET /v1/accounts/acct_1/threads/mentions",
      "POST /v1/accounts/acct_1/threads/1790/replies",
      "POST /v1/accounts/acct_1/threads/replies/1791/hide",
      "POST /v1/accounts/acct_1/threads/replies/1791/unhide",
      "GET /v1/accounts/acct_2/whatsapp/phone",
      "GET /v1/accounts/acct_2/whatsapp/templates",
      "POST /v1/accounts/acct_2/whatsapp/templates",
      "POST /v1/accounts/acct_2/whatsapp/messages",
    ]);
    expectKeysOnWrites(calls);
  });

  it("resolves threads.createReply with the job of the 202", async () => {
    const job = {
      object: "threads_reply_job",
      status: "publishing",
      container_provider_id: "1800",
      reply_to_provider_id: "1790",
    };
    const { fetch } = mockFetch(json(job, 202));
    const { data, response } = await client(fetch)
      .meta.threads.createReply("acct_1", "1790", { text: "Thank you" })
      .withResponse();
    expect(response.status).toBe(202);
    expect(data.status).toBe("publishing");
  });

  it("pages replies and templates, and maps a platform failure to InternalServerError", async () => {
    const replies = mockFetch(json(list([{ provider_id: "1" }], "n")), json(list([{ provider_id: "2" }], null)));
    const seen: string[] = [];
    for await (const reply of client(replies.fetch).meta.threads.listReplies("acct_1", "1790")) {
      seen.push(reply.provider_id);
    }
    expect(seen).toEqual(["1", "2"]);
    expect(replies.calls[1]!.url.pathname).toBe("/v1/accounts/acct_1/threads/1790/replies");

    const templates = mockFetch(json(list([{ name: "a" }], "n")), json(list([{ name: "b" }], null)));
    const page = await client(templates.fetch).meta.whatsapp.templates.list("acct_2");
    expect(page.hasNextPage()).toBe(true);
    expect((await page.nextPage()).data).toHaveLength(1);

    const failing = mockFetch(problem(502, "platform_error", { error_type: "platform" }));
    await expect(client(failing.fetch, { maxRetries: 0 }).meta.whatsapp.retrievePhone("acct_2")).rejects.toBeInstanceOf(
      InternalServerError,
    );
  });
});
