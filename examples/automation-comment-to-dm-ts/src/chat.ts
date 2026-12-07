/**
 * The model as the agent loop sees it: an OpenAI-compatible chat completions call with tools (OpenAI, Gemini's
 * OpenAI endpoint, Ollama, vLLM and others). Plain fetch, no provider SDK; any `ChatFn` will do, a test fake too.
 */
export interface ToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export type ChatMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** A tool as chat completions take it: the toolkit's name, description and JSON Schema. */
export interface ChatTool {
  type: "function";
  function: { name: string; description: string; parameters: unknown };
}

/** One turn: the conversation so far and the tools, to the model's next assistant message. */
export type ChatFn = (messages: ChatMessage[], tools: ChatTool[]) => Promise<Extract<ChatMessage, { role: "assistant" }>>;

export interface ChatCompletionsOptions {
  /** Base URL ending before `/chat/completions`, such as https://api.openai.com/v1. */
  baseURL: string;
  apiKey: string;
  model: string;
  /** Attempts in all before the call fails. Default 3, with exponential backoff between them. */
  attempts?: number;
  /** Milliseconds before the first retry; doubled each time. Default 500. */
  backoffMs?: number;
  fetch?: typeof fetch;
}

interface Completion {
  choices?: { message?: { content?: string | null; tool_calls?: ToolCall[] } }[];
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** A `ChatFn` over an OpenAI-compatible API. It throws once every attempt failed; the agent then hands off. */
export function chatCompletions(options: ChatCompletionsOptions): ChatFn {
  const fetchImpl = options.fetch ?? globalThis.fetch;
  const attempts = options.attempts ?? 3;
  const backoff = options.backoffMs ?? 500;
  return async (messages, tools) => {
    let last: unknown;
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        const response = await fetchImpl(`${options.baseURL.replace(/\/+$/, "")}/chat/completions`, {
          method: "POST",
          headers: { authorization: `Bearer ${options.apiKey}`, "content-type": "application/json" },
          body: JSON.stringify({ model: options.model, messages, tools, tool_choice: "auto" }),
        });
        if (!response.ok) throw new Error(`the model API answered ${response.status}`);
        const message = ((await response.json()) as Completion).choices?.[0]?.message;
        return { role: "assistant", content: message?.content ?? null, ...(message?.tool_calls?.length ? { tool_calls: message.tool_calls } : {}) };
      } catch (error) {
        last = error;
        console.error(`model attempt ${attempt} of ${attempts} failed: ${error instanceof Error ? error.message : String(error)}`);
        if (attempt < attempts) await sleep(backoff * 2 ** (attempt - 1));
      }
    }
    throw new Error("the model is unavailable", { cause: last });
  };
}
