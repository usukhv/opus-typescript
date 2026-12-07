import { describe, expect, it } from "vitest";

import { client, json, list, mockFetch, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

describe("lead forms, welcome messages and Messenger events", () => {
  it("maps every method to its operation", async () => {
    const { calls, fetch } = mockFetch(json(list([], null)));
    const opus = client(fetch);

    await opus.meta.leads.forms.archive("acct_1", "880001");
    await opus.meta.leads.forms.getSettings("acct_1", "880001");
    await opus.meta.leads.forms.putSettings("acct_1", "880001", { scores: { guests: { large: 30 } } });
    await opus.meta.ads.welcomeMessageFlows.list("acct_1");
    await opus.meta.ads.welcomeMessageFlows.create("acct_1", { name: "Hi", text: "Hello", platforms: ["messenger"] });
    await opus.meta.ads.welcomeMessageFlows.delete("acct_1", "5566");
    await opus.testHelpers.simulateMessengerEvent({ account_id: "acct_1", type: "feedback", score: 5 });

    expect(calls.map(line)).toEqual([
      "POST /v1/accounts/acct_1/lead-forms/880001/archive",
      "GET /v1/accounts/acct_1/lead-forms/880001/settings",
      "PUT /v1/accounts/acct_1/lead-forms/880001/settings",
      "GET /v1/accounts/acct_1/welcome-message-flows",
      "POST /v1/accounts/acct_1/welcome-message-flows",
      "DELETE /v1/accounts/acct_1/welcome-message-flows/5566",
      "POST /v1/test_helpers/messenger_events",
    ]);
    expect(JSON.parse(calls[2]!.body!)).toEqual({ scores: { guests: { large: 30 } } });
    expect(calls[6]!.headers.get("idempotency-key")).toMatch(KEY);
  });
});
