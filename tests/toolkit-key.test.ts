import { describe, expect, it } from "vitest";

import { grantsOf, Toolkit, type KeyContext } from "../src/tools/index.js";
import { client, json, mockFetch } from "./helpers.js";

function me(key: Partial<KeyContext>): Response {
  return json({
    object: "me",
    organization: { id: "org_1", object: "organization" },
    key: {
      id: "key_1",
      object: "api_key",
      scopes: [],
      kind: "standard",
      workspace_id: null,
      account_ids: null,
      publish_mode: "publish",
      message_mode: "send",
      ...key,
    },
  });
}

async function forKey(key: Partial<KeyContext>, options: Parameters<typeof Toolkit.forKey>[1] = {}) {
  const { calls, fetch } = mockFetch(me(key));
  const toolkit = await Toolkit.forKey(client(fetch), options);
  return { toolkit, names: toolkit.tools.map((t) => t.name), calls };
}

describe("Toolkit.forKey", () => {
  it("lists only the tools the key's scopes open, asking GET /v1/me once", async () => {
    const { names, calls } = await forKey({ kind: "agent", scopes: ["inbox:read", "inbox:send"] });
    expect(calls.map((c) => c.url.pathname)).toEqual(["/v1/me"]);
    // inbox:read includes contacts:read, so the contact reads come with it.
    expect(names).toEqual([
      "get_contact",
      "get_context",
      "get_conversation",
      "get_conversation_context",
      "list_conversations",
      "list_messages",
      "request_handoff",
      "resolve_conversation",
      "search_contacts",
      "send_message",
      "start_form",
    ]);
  });

  it("expands legacy and implied scopes as the API does", () => {
    const read = grantsOf({ scopes: ["read"] });
    expect(read.has("inbox:read") && read.has("events:read") && read.has("usage:read")).toBe(true);
    expect(read.has("inbox:send")).toBe(false);
    expect(grantsOf({ scopes: ["accounts:read"] }).has("whatsapp_templates:read")).toBe(true);
    expect(grantsOf({ scopes: ["write"], kind: "agent" }).has("keys:write")).toBe(false);
    expect(grantsOf({ scopes: ["write"], kind: "standard" }).has("keys:write")).toBe(true);
  });

  it("narrows an account key to its accounts and hides the tools it may not call", async () => {
    const { toolkit, names } = await forKey({ scopes: ["read", "messaging"], account_ids: ["acct_1", "acct_2"] });
    for (const name of ["send_sms", "estimate_sms", "list_events", "get_analytics_summary"]) expect(names).not.toContain(name);
    const properties = toolkit.get("list_conversations")?.inputSchema.properties as Record<string, Record<string, unknown>>;
    expect(properties.account_id?.enum).toEqual(["acct_1", "acct_2"]);
  });

  it("drops the optional workspace input for a key bound to one workspace", async () => {
    const { toolkit } = await forKey({ scopes: ["read"], workspace_id: "ws_1" });
    const tool = toolkit.get("list_conversations");
    expect(tool?.definition.inputs.map((i) => i.name)).not.toContain("workspace_id");
    expect(Object.keys((tool?.inputSchema.properties ?? {}) as object)).not.toContain("workspace_id");
  });

  it("offers create_post only to a key that publishes", async () => {
    expect((await forKey({ scopes: ["posts:write"], publish_mode: "draft" })).names).not.toContain("create_post");
    expect((await forKey({ scopes: ["posts:write"], publish_mode: "publish" })).names).toContain("create_post");
  });

  it("follows a suggest-only key into suggest mode, and refuses send mode for it", async () => {
    const { toolkit } = await forKey({ scopes: ["messaging", "inbox:read"], message_mode: "suggest" });
    expect(toolkit.mode).toBe("suggest");
    expect(toolkit.get("send_sms")).toBeUndefined();
    await expect(forKey({ scopes: ["messaging"], message_mode: "suggest" }, { mode: "send" })).rejects.toThrow(/only suggests/);
  });
});
