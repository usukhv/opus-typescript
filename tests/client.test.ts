import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import Opus, { API_VERSION, ENVIRONMENTS, OpusError, SDK_VERSION } from "../src/index.js";
import { client, json, mockFetch, REQUEST_ID } from "./helpers.js";

const me = {
  object: "me",
  organization: { id: "org_1", object: "organization", name: "Acme", status: "active", api_version: "2026-12-01" },
  key: { id: "key_1", object: "api_key" },
  usage: { date: "2026-11-12", message: { used: 1, cap: 10 }, post: { used: 0, cap: 5 } },
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Opus client", () => {
  it("sends the key, the pinned API version and the client name", async () => {
    const { calls, fetch } = mockFetch(json(me));
    const result = await client(fetch).me.retrieve();

    expect(result.organization.name).toBe("Acme");
    const call = calls[0]!;
    expect(call.method).toBe("GET");
    expect(call.url.toString()).toBe("https://api.opus.mn/v1/me");
    expect(call.headers.get("authorization")).toBe("Bearer opus_test_key");
    expect(call.headers.get("opus-version")).toBe(API_VERSION);
    expect(call.headers.get("opus-client")).toBe(`opus-sdk-ts/${SDK_VERSION}`);
    expect(call.headers.get("accept")).toBe("application/json");
    expect(call.headers.has("idempotency-key")).toBe(false);
    expect(call.headers.has("content-type")).toBe(false);
  });

  it("keeps SDK_VERSION equal to package.json and pins a dated API version", () => {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    expect(SDK_VERSION).toBe(pkg.version);
    expect(API_VERSION).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("reads OPUS_API_KEY and OPUS_BASE_URL from the environment", async () => {
    vi.stubEnv("OPUS_API_KEY", "opus_live_fromenv");
    vi.stubEnv("OPUS_BASE_URL", "http://localhost:8080/v1");
    const { calls, fetch } = mockFetch(json(me));
    await new Opus({ fetch }).me.retrieve();
    expect(calls[0]!.headers.get("authorization")).toBe("Bearer opus_live_fromenv");
    expect(calls[0]!.url.toString()).toBe("http://localhost:8080/v1/me");
  });

  it("refuses to start without a key", () => {
    vi.stubEnv("OPUS_API_KEY", "");
    expect(() => new Opus({ fetch: mockFetch().fetch })).toThrow(OpusError);
    expect(() => new Opus({ fetch: mockFetch().fetch })).toThrow(/OPUS_API_KEY/);
  });

  it("selects the production environment and lets baseURL win over it", () => {
    const { fetch } = mockFetch();
    expect(new Opus({ apiKey: "k", fetch, environment: "production" }).baseURL).toBe(ENVIRONMENTS.production);
    expect(new Opus({ apiKey: "k", fetch, environment: "production", baseURL: "http://x/v1" }).baseURL).toBe("http://x/v1");
    expect(new Opus({ apiKey: "k", fetch }).baseURL).toBe("https://api.opus.mn/v1");
    expect(() => new Opus({ apiKey: "k", fetch, environment: "next" as "production" })).toThrow(/Unknown environment/);
  });

  it("sends an overridden Opus-Version and default headers", async () => {
    const { calls, fetch } = mockFetch(json(me));
    await client(fetch, { version: "2027-01-01", defaultHeaders: { "X-Trace": "t1" } }).me.retrieve();
    expect(calls[0]!.headers.get("opus-version")).toBe("2027-01-01");
    expect(calls[0]!.headers.get("x-trace")).toBe("t1");
  });

  it("refuses to run in a browser unless allowed", () => {
    vi.stubGlobal("window", {});
    vi.stubGlobal("document", {});
    const { fetch } = mockFetch();
    expect(() => new Opus({ apiKey: "k", fetch })).toThrow(/dangerouslyAllowBrowser/);
    expect(() => new Opus({ apiKey: "k", fetch, dangerouslyAllowBrowser: true })).not.toThrow();
  });

  it("serialises query parameters and skips the empty ones", async () => {
    const { calls, fetch } = mockFetch(json({ object: "list", data: [], has_more: false, next_cursor: null }));
    await client(fetch).requests.list({ status: "4xx", method: "POST", limit: 10, route: undefined });
    const url = calls[0]!.url;
    expect(url.pathname).toBe("/v1/requests");
    expect(url.searchParams.get("status")).toBe("4xx");
    expect(url.searchParams.get("method")).toBe("POST");
    expect(url.searchParams.get("limit")).toBe("10");
    expect(url.searchParams.has("route")).toBe(false);
  });

  it("encodes path parameters and rejects empty ones", async () => {
    const { calls, fetch } = mockFetch(json({ id: "ws_1", object: "workspace" }));
    const opus = client(fetch);
    await opus.workspaces.retrieve("ws_1/../x");
    expect(calls[0]!.url.pathname).toBe("/v1/workspaces/ws_1%2F..%2Fx");
    expect(() => opus.workspaces.retrieve("")).toThrow(TypeError);
  });

  it("sends a JSON body with its content type", async () => {
    const { calls, fetch } = mockFetch(json({ id: "ws_1", object: "workspace" }, 201));
    await client(fetch).workspaces.create({ external_id: "customer-42", name: "Blue Sky Cafe" });
    expect(calls[0]!.method).toBe("POST");
    expect(calls[0]!.headers.get("content-type")).toBe("application/json");
    expect(JSON.parse(calls[0]!.body!)).toEqual({ external_id: "customer-42", name: "Blue Sky Cafe" });
  });

  it("maps every namespace to its operation", async () => {
    const empty = { object: "list", data: [], has_more: false, next_cursor: null };
    const { calls, fetch } = mockFetch(json(empty));
    const opus = client(fetch);
    await opus.apiKeys.list();
    await opus.apiKeys.revoke("key_1");
    await opus.apiKeys.create({ scopes: ["read"] });
    await opus.webhooks.endpoints.list();
    await opus.webhooks.endpoints.create({ url: "https://example.com/h", event_types: ["*"] });
    await opus.webhooks.endpoints.disable("we_1");
    await opus.webhooks.endpoints.enable("we_1");
    await opus.webhooks.deliveries.list({ status: "dead" });
    await opus.webhooks.deliveries.redeliver("wd_1");
    await opus.webhooks.sendTestEvent();
    await opus.audit.list({ action: "api_key.created" });
    await opus.requests.retrieve("req_1");
    await opus.usage.retrieve({ group_by: "kind" });
    await opus.billing.balance();
    await opus.billing.usage({ since: "2026-11-01" });
    await opus.billing.setSpendLimit({ monthly_limit: 100000 });
    await opus.billing.retrievePayment("pay_1");
    await opus.billing.subscription();
    await opus.billing.workspaceSpendLimit("ws_1");
    await opus.billing.setWorkspaceSpendLimit("ws_1", { monthly_limit: 20000 });
    await opus.testHelpers.simulateBillingBalance({ available: 0, currency: "MNT" });
    await opus.workspaces.list();
    expect(calls.map((c) => `${c.method} ${c.url.pathname}${c.url.search}`)).toEqual([
      "GET /v1/api-keys",
      "DELETE /v1/api-keys/key_1",
      "POST /v1/api-keys",
      "GET /v1/webhooks/endpoints",
      "POST /v1/webhooks/endpoints",
      "DELETE /v1/webhooks/endpoints/we_1",
      "POST /v1/webhooks/endpoints/we_1/enable",
      "GET /v1/webhooks/deliveries?status=dead",
      "POST /v1/webhooks/deliveries/wd_1/redeliver",
      "POST /v1/webhooks/test",
      "GET /v1/audit?action=api_key.created",
      "GET /v1/requests/req_1",
      "GET /v1/usage?group_by=kind",
      "GET /v1/billing/balance",
      "GET /v1/billing/usage?since=2026-11-01",
      "PUT /v1/billing/spend_limit",
      "GET /v1/billing/payments/pay_1",
      "GET /v1/billing/subscription",
      "GET /v1/billing/workspaces/ws_1/spend_limit",
      "PUT /v1/billing/workspaces/ws_1/spend_limit",
      "POST /v1/test_helpers/billing/balance",
      "GET /v1/workspaces",
    ]);
  });

  it("exposes the response, request id, rate limit and replay flag through withResponse", async () => {
    const { fetch } = mockFetch(
      json({ id: "ws_1", object: "workspace" }, 201, {
        "x-ratelimit-limit": "120",
        "x-ratelimit-remaining": "117",
        "x-ratelimit-reset": "42",
        "idempotent-replayed": "true",
      }),
    );
    const result = await client(fetch).workspaces.create({ external_id: "c", name: "n" }).withResponse();
    expect(result.data.id).toBe("ws_1");
    expect(result.response.status).toBe(201);
    expect(result.requestId).toBe(REQUEST_ID);
    expect(result.apiVersion).toBe("2026-12-01");
    expect(result.rateLimit).toEqual({ limit: 120, remaining: 117, reset: 42 });
    expect(result.idempotentReplayed).toBe(true);
  });

  it("calls uncovered operations through request() with the same machinery", async () => {
    const { calls, fetch } = mockFetch(json({ ok: true }, 202));
    const result = await client(fetch).request<{ ok: boolean }>("POST", "/sms/messages", {
      body: { to: "+97699112233", text: "hi" },
      query: { wait: 10 },
    });
    expect(result.ok).toBe(true);
    expect(calls[0]!.url.toString()).toBe("https://api.opus.mn/v1/sms/messages?wait=10");
    expect(calls[0]!.headers.get("idempotency-key")).toMatch(/^[0-9a-f-]{32,36}$/);
  });
});
