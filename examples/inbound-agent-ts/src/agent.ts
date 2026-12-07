import { OpusAPIError, type Opus, type WebhookEvent } from "@opusmn/sdk";
import { buildInput, type ModelFn } from "./model.js";

export interface AgentOptions {
  model: ModelFn;
  /** `suggest` stores each reply as a draft for a person to approve in the console; `send` (default) sends it. */
  mode?: "send" | "suggest";
  /** The model's instructions; the default is `DEFAULT_INSTRUCTIONS`. */
  instructions?: string;
  /** How many of the last messages the model reads, 0 to 50. Default 20. */
  messages?: number;
}

export type Outcome =
  | { action: "replied" | "suggested"; messageId: string }
  | { action: "handed_off"; reason: string }
  | { action: "skipped"; reason: string };

/**
 * Codes that end the delivery without a retry: the API refused on purpose (a person took the conversation, the
 * organization paused its agents, the per-conversation cap is reached), and a retry would be refused the same way.
 */
const FINAL_CODES = new Set(["conversation_handed_off", "agents_paused", "conversation_cap_exceeded", "outside_window"]);

/**
 * Handles one event: on `message.received` reads the conversation's context, asks the model, and replies (or
 * suggests a draft) or hands the conversation to a person. Every write carries an idempotency key derived from the
 * event id, so a delivery that Opus retries acts once. Anything else the API answers is thrown, and Opus retries.
 */
export async function handleEvent(opus: Opus, event: WebhookEvent, options: AgentOptions): Promise<Outcome> {
  if (event.type !== "message.received") return { action: "skipped", reason: `not handled: ${event.type}` };
  const conversationId = event.data.conversation.id;
  const suggest = options.mode === "suggest";
  const context = await opus.conversations.context(conversationId, { messages: options.messages ?? 20 });
  if (context.handoff?.state === "human" && !suggest) {
    return { action: "skipped", reason: "a person has the conversation" };
  }
  if (!context.capabilities.can_send || !context.capabilities.allowed.includes("text")) {
    return { action: "skipped", reason: `cannot send text now: ${context.capabilities.reason ?? context.capabilities.window.state}` };
  }
  const decision = await options.model(buildInput(context, options.instructions));
  try {
    if (decision.type === "ignore") return { action: "skipped", reason: decision.reason };
    if (decision.type === "handoff") {
      await opus.conversations.handoff(conversationId, { reason: decision.reason }, { idempotencyKey: `handoff-${event.id}` });
      return { action: "handed_off", reason: decision.reason };
    }
    const reply = await opus.messages.create(
      { conversation: conversationId, text: decision.text, ...(suggest ? { mode: "suggest" } : {}) },
      { idempotencyKey: `reply-${event.id}` },
    );
    return { action: suggest ? "suggested" : "replied", messageId: reply.id };
  } catch (error) {
    if (error instanceof OpusAPIError && error.code && FINAL_CODES.has(error.code)) {
      return { action: "skipped", reason: `${error.code}: ${error.hint ?? error.message}` };
    }
    throw error;
  }
}
