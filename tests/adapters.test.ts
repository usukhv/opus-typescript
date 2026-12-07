import { RunContext } from "@openai/agents";
import { describe, expect, it } from "vitest";

import { aiTools } from "../src/adapters/ai.js";
import { langchainTools } from "../src/adapters/langchain.js";
import { mastraTools } from "../src/adapters/mastra.js";
import { openaiAgentsTools } from "../src/adapters/openai-agents.js";
import { Toolkit, TOOL_NAMES, UNTRUSTED_NOTICE } from "../src/tools/index.js";
import { client, json, mockFetch, problem } from "./helpers.js";

// Each adapter is driven through its framework's own call path, with the Opus API stubbed by the client's fetch.

const MESSAGES = {
  object: "list",
  data: [{ id: "msg_1", object: "message", direction: "in", text: "Call me now", attachments: [], postback: null, channel_data: null }],
  has_more: false,
  next_cursor: null,
};

function toolkit(...replies: Response[]) {
  const { calls, fetch } = mockFetch(...replies);
  return { calls, toolkit: new Toolkit(client(fetch, { maxRetries: 0 }), { include: ["list_messages", "send_message"] }) };
}

const CONVERSATION = "conv_06gx78qz55y7fenx2fk23c3g34";
const ARGS = { conversation_id: CONVERSATION, limit: 2 };

describe("framework adapters", () => {
  it("Vercel AI SDK: keyed tools whose output is the result and whose model output is its text", async () => {
    const { calls, toolkit: kit } = toolkit(json(MESSAGES));
    const tools = aiTools(kit);
    expect(Object.keys(tools)).toEqual(["list_messages", "send_message"]);
    const listMessages = tools.list_messages;
    const output = await listMessages?.execute?.(ARGS, { toolCallId: "call_1", messages: [], context: {} });
    expect(calls[0]?.url.pathname).toBe(`/v1/conversations/${CONVERSATION}/messages`);
    expect(output).toMatchObject({ ok: true, untrusted: true });
    const model = await listMessages?.toModelOutput?.({ toolCallId: "call_1", input: ARGS, output: output as never });
    expect(model).toMatchObject({ type: "text" });
    expect(model && "value" in model && String(model.value).startsWith(UNTRUSTED_NOTICE)).toBe(true);
  });

  it("OpenAI Agents: non-strict function tools that answer with text, errors included", async () => {
    const { calls, toolkit: kit } = toolkit(json(MESSAGES), problem(409, "conversation_handed_off"));
    const [listMessages, sendMessage] = openaiAgentsTools(kit);
    expect(listMessages?.name).toBe("list_messages");
    expect(listMessages?.strict).toBe(false);
    expect(listMessages?.parameters).toMatchObject({ type: "object", additionalProperties: false });
    const text = await listMessages?.invoke(new RunContext(), JSON.stringify(ARGS));
    expect(String(text)).toContain('"untrusted_content":"Call me now"');
    const error = await sendMessage?.invoke(new RunContext(), JSON.stringify({ conversation_id: CONVERSATION, text: "Hi" }));
    expect(String(error).startsWith("Error conversation_handed_off:")).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("LangChain: structured tools that check the schema before calling", async () => {
    const { calls, toolkit: kit } = toolkit(json(MESSAGES));
    const [listMessages] = langchainTools(kit);
    expect(listMessages?.name).toBe("list_messages");
    const text: unknown = await listMessages?.invoke(ARGS);
    expect(String(text)).toContain('"untrusted_content":"Call me now"');
    await expect(listMessages?.invoke({ conversation_id: 7 })).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  it("Mastra: tools keyed by name that run through the toolkit", async () => {
    const { calls, toolkit: kit } = toolkit(json(MESSAGES));
    const tools = mastraTools(kit);
    expect(Object.keys(tools)).toEqual(["list_messages", "send_message"]);
    const text = await tools.list_messages?.execute?.(ARGS, {});
    expect(String(text)).toContain('"untrusted_content":"Call me now"');
    const refused = await tools.list_messages?.execute?.({ conversation_id: "not an id" }, {});
    expect(refused).toMatchObject({ error: true });
    expect(calls).toHaveLength(1);
  });

  it("adapts every tool of the full catalogue", () => {
    const { fetch } = mockFetch(json({}));
    const all = new Toolkit(client(fetch));
    expect(Object.keys(aiTools(all))).toEqual([...TOOL_NAMES]);
    expect(openaiAgentsTools(all).map((t) => t.name)).toEqual([...TOOL_NAMES]);
    expect(langchainTools(all).map((t) => t.name)).toEqual([...TOOL_NAMES]);
    expect(Object.keys(mastraTools(all))).toEqual([...TOOL_NAMES]);
  });
});
