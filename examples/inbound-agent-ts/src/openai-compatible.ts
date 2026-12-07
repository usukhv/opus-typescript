import type { AgentDecision, AgentInput, ModelFn } from "./model.js";

/**
 * A model behind an OpenAI-compatible chat completions API (OpenAI, Gemini's OpenAI endpoint, Ollama, vLLM and
 * others), deciding through function calling: the model calls `reply` or `handoff`. Plain fetch, no provider SDK.
 */
export interface ChatCompletionsOptions {
  /** Base URL ending before `/chat/completions`, such as https://api.openai.com/v1. */
  baseURL: string;
  apiKey: string;
  model: string;
  /** Attempts in all before giving up. Default 3, with exponential backoff between them. */
  attempts?: number;
  /** Milliseconds before the first retry; doubled each time. Default 500. */
  backoffMs?: number;
  fetch?: typeof fetch;
}

const TOOLS = [
  {
    type: "function",
    function: {
      name: "reply",
      description: "Send this text to the customer as the answer.",
      parameters: {
        type: "object",
        properties: { text: { type: "string", description: "The answer, as the customer will read it." } },
        required: ["text"],
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "handoff",
      description: "Hand the conversation to a person of the business instead of answering.",
      parameters: {
        type: "object",
        properties: { reason: { type: "string", description: "Why a person should take over, in one sentence." } },
        required: ["reason"],
        additionalProperties: false,
      },
    },
  },
];

interface ToolCall {
  function?: { name?: string; arguments?: string };
}
interface Completion {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
}

function messagesOf(input: AgentInput) {
  return [
    { role: "system", content: input.instructions },
    ...input.transcript.map((line) =>
      line.role === "customer"
        ? { role: "user", content: line.text }
        : { role: "assistant", content: line.text },
    ),
  ];
}

/** The decision of a completion: its first tool call, or its text as a reply when the model wrote one instead. */
export function decisionOf(completion: Completion): AgentDecision {
  const message = completion.choices?.[0]?.message;
  const call = message?.tool_calls?.[0]?.function;
  if (call?.name) {
    const args = JSON.parse(call.arguments ?? "{}") as { text?: unknown; reason?: unknown };
    if (call.name === "reply" && typeof args.text === "string" && args.text.trim() !== "") return { type: "reply", text: args.text };
    if (call.name === "handoff") return { type: "handoff", reason: typeof args.reason === "string" ? args.reason : "asked for a person" };
  }
  const text = message?.content?.trim();
  return text ? { type: "reply", text } : { type: "handoff", reason: "the model gave no answer" };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The model as a `ModelFn`. A failed call is repeated (`attempts`, exponential backoff); when every attempt fails
 * the decision is a handoff, so the customer gets a person rather than silence.
 */
export function chatCompletionsModel(options: ChatCompletionsOptions): ModelFn {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const attempts = options.attempts ?? 3;
  const backoff = options.backoffMs ?? 500;
  return async (input) => {
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const response = await fetchImpl(`${options.baseURL.replace(/\/+$/, "")}/chat/completions`, {
          method: "POST",
          headers: { authorization: `Bearer ${options.apiKey}`, "content-type": "application/json" },
          body: JSON.stringify({ model: options.model, messages: messagesOf(input), tools: TOOLS, tool_choice: "required" }),
        });
        if (!response.ok) throw new Error(`the model API answered ${response.status}`);
        return decisionOf((await response.json()) as Completion);
      } catch (error) {
        console.error(`model attempt ${attempt} of ${attempts} failed: ${error instanceof Error ? error.message : String(error)}`);
        if (attempt < attempts) await sleep(backoff * 2 ** (attempt - 1));
      }
    }
    return { type: "handoff", reason: "the assistant is unavailable" };
  };
}
