import { describe, expect, it } from "vitest";

import { client, json, list, mockFetch, type RecordedCall } from "./helpers.js";

const KEY = /^[0-9a-f-]{32,36}$/;

const line = (call: RecordedCall) => `${call.method} ${call.url.pathname}${call.url.search}`;

describe("ai gateway", () => {
  it("maps every method to its operation and keys the writes", async () => {
    const { calls, fetch } = mockFetch(json(list([], null)));
    const opus = client(fetch);

    await opus.ai.listModels();
    await opus.ai.createChatCompletion({ model: "claude-sonnet-5-5", messages: [{ role: "user", content: "Hi" }] });
    await opus.ai.createEmbeddings({ model: "gemini-embedding-2", input: "Hi" });
    await opus.ai.providerKeys.create({ workspace_id: "ws_1", provider: "anthropic", api_key: "sk-ant-12345678" });
    await opus.ai.providerKeys.list({ workspace_id: "ws_1" });
    await opus.ai.providerKeys.retrieve("aipk_1");
    await opus.ai.providerKeys.update("aipk_1", { status: "disabled" });
    await opus.ai.providerKeys.delete("aipk_1");
    await opus.ai.tokenCaps.list({ limit: 5 });
    await opus.ai.tokenCaps.retrieve("key_1");
    await opus.ai.tokenCaps.set("ws_1", { daily_tokens: 1000, monthly_tokens: null });

    expect(calls.map(line)).toEqual([
      "GET /v1/ai/models",
      "POST /v1/ai/chat/completions",
      "POST /v1/ai/embeddings",
      "POST /v1/ai/provider_keys",
      "GET /v1/ai/provider_keys?workspace_id=ws_1",
      "GET /v1/ai/provider_keys/aipk_1",
      "PATCH /v1/ai/provider_keys/aipk_1",
      "DELETE /v1/ai/provider_keys/aipk_1",
      "GET /v1/ai/token_caps?limit=5",
      "GET /v1/ai/token_caps/key_1",
      "PUT /v1/ai/token_caps/ws_1",
    ]);
    for (const i of [3, 6, 7, 10]) {
      expect(calls[i]!.headers.get("idempotency-key"), line(calls[i]!)).toMatch(KEY);
    }
    // The SDK answers whole, never a stream.
    expect(JSON.parse(calls[1]!.body ?? "{}")).toMatchObject({ stream: false });
    expect(JSON.parse(calls[10]!.body ?? "{}")).toEqual({ daily_tokens: 1000, monthly_tokens: null });
  });
});
