import { describe, expect, it } from "vitest";

import { client, json, list, mockFetch, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

describe("protocols, connections, widgets and email", () => {
  it("maps every method to its operation and keys the writes", async () => {
    const { calls, fetch } = mockFetch(json(list([], null)));
    const opus = client(fetch);

    await opus.protocols.list({ workspace_id: "ws_1" });
    await opus.protocols.update("graphql", { enabled: true });
    await opus.connections.list({ kind: "account" });
    await opus.analytics.protocols({ granularity: "day" });
    await opus.widgets.create({ name: "Shop", allowed_origins: ["https://shop.example"] });
    await opus.widgets.list({ limit: 1 });
    await opus.widgets.retrieve("wgt_1");
    await opus.widgets.update("wgt_1", { name: "Shop 2" });
    await opus.widgets.delete("wgt_1");
    await opus.email.createInbox({ name: "Support", address: "support" });
    await opus.email.createDomain({ name: "bluesky.mn" });
    await opus.email.listDomains();
    await opus.email.retrieveDomain("edom_1");
    await opus.email.verifyDomain("edom_1");
    await opus.email.deleteDomain("edom_1");

    expect(calls.map(line)).toEqual([
      "GET /v1/protocols?workspace_id=ws_1",
      "PATCH /v1/protocols/graphql",
      "GET /v1/connections?kind=account",
      "GET /v1/analytics/protocols?granularity=day",
      "POST /v1/widgets",
      "GET /v1/widgets?limit=1",
      "GET /v1/widgets/wgt_1",
      "PATCH /v1/widgets/wgt_1",
      "DELETE /v1/widgets/wgt_1",
      "POST /v1/accounts/email",
      "POST /v1/email/domains",
      "GET /v1/email/domains",
      "GET /v1/email/domains/edom_1",
      "POST /v1/email/domains/edom_1/verify",
      "DELETE /v1/email/domains/edom_1",
    ]);
    for (const i of [1, 4, 7, 8, 9, 10, 13, 14]) {
      expect(calls[i]!.headers.get("idempotency-key"), line(calls[i]!)).toMatch(KEY);
    }
    expect(calls[0]!.headers.has("idempotency-key")).toBe(false);
    expect(JSON.parse(calls[1]!.body ?? "{}")).toEqual({ enabled: true });
  });
});
