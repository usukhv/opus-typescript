import { OpusAPIError, type Opus, type WebhookEvent } from "@opusmn/sdk";
import { DEFAULT_TAG, THANKS_EN } from "./rule.js";

export interface HandlerOptions {
  opus: Opus;
  /** The story mention rule (`aut_...`). While it is enabled the rule thanks people and the handler stays out. */
  ruleId?: string;
  /** The thank-you the handler sends when no enabled rule does. */
  text?: string;
  /** The short, plain thank-you sent when the rule's own reply failed. */
  fallbackText?: string;
  tag?: string;
}

export type Outcome =
  | { action: "thanked"; messageId: string; tagged: boolean }
  | { action: "skipped"; reason: string };

export const FALLBACK_TEXT = "Thank you for the mention!";

/**
 * Refusals that end the delivery without a retry: the API refused on purpose (a person took the conversation, the
 * organization paused its agents, the per-conversation cap is reached, the window is closed), and a retry would be
 * refused the same way.
 */
const FINAL_CODES = new Set(["conversation_handed_off", "agents_paused", "conversation_cap_exceeded", "outside_window"]);

/** Why a rule's reply did not go that a second message would not fix either. */
const NOT_RETRIED = new Set(["outside_window", "handed_off", "agents_paused", "conversation_cap", "recipient_blocked", "account_not_active"]);

/**
 * The webhook side of the starter:
 *
 * - `message.received` with a story mention: when the rule is enabled it thanks the person, and the handler does
 *   nothing; without the rule (none configured, disabled or deleted) the handler thanks them and tags the contact.
 * - `automation.action_failed` of the rule's `reply`: a short plain thank-you instead, unless the reason is one a
 *   second message would meet as well (window closed, handed off, paused, capped).
 *
 * Every message carries an idempotency key from the event or the run, so a retried delivery sends once. Nothing
 * here sends with `human_agent`: automated messages never may.
 */
export async function handleEvent(event: WebhookEvent, options: HandlerOptions): Promise<Outcome> {
  try {
    if (event.type === "message.received") return await thank(event, options);
    if (event.type === "automation.action_failed") return await fallback(event, options);
    return { action: "skipped", reason: `not handled: ${event.type}` };
  } catch (error) {
    if (error instanceof OpusAPIError && error.code && FINAL_CODES.has(error.code)) {
      return { action: "skipped", reason: `${error.code}: ${error.hint ?? error.message}` };
    }
    throw error;
  }
}

async function ruleEnabled(opus: Opus, ruleId: string | undefined): Promise<boolean> {
  if (!ruleId) return false;
  try {
    return (await opus.automations.retrieve(ruleId)).status === "enabled";
  } catch (error) {
    if (error instanceof OpusAPIError && error.status === 404) return false;
    throw error;
  }
}

async function thank(event: Extract<WebhookEvent, { type: "message.received" }>, options: HandlerOptions): Promise<Outcome> {
  if (event.data.object.entry_point?.type !== "story_mention") return { action: "skipped", reason: "not a story mention" };
  const { opus } = options;
  if (await ruleEnabled(opus, options.ruleId)) return { action: "skipped", reason: `the rule ${options.ruleId} thanks them` };
  const conversation = event.data.conversation;
  const context = await opus.conversations.context(conversation.id, { messages: 1 });
  if (context.handoff?.state === "human") return { action: "skipped", reason: "a person has the conversation" };
  if (!context.capabilities.can_send || !context.capabilities.allowed.includes("text")) {
    return { action: "skipped", reason: `cannot send text now: ${context.capabilities.reason ?? context.capabilities.window.state}` };
  }
  const message = await opus.messages.create(
    { conversation: conversation.id, text: options.text ?? THANKS_EN },
    { idempotencyKey: `thanks-${event.id}` },
  );
  const contactId = conversation.participant?.contact_id;
  if (contactId) await opus.contacts.addTags(contactId, { tags: [options.tag ?? DEFAULT_TAG] });
  return { action: "thanked", messageId: message.id, tagged: Boolean(contactId) };
}

async function fallback(event: Extract<WebhookEvent, { type: "automation.action_failed" }>, options: HandlerOptions): Promise<Outcome> {
  const run = event.data.object;
  const failed = event.data.action;
  if (!options.ruleId || run.automation_id !== options.ruleId) return { action: "skipped", reason: `not this starter's rule: ${run.automation_id}` };
  if (failed.type !== "reply") return { action: "skipped", reason: `${failed.type} failed; only a failed reply gets a fallback` };
  const why = failed.error?.code ?? failed.reason ?? "unknown";
  if (NOT_RETRIED.has(why)) return { action: "skipped", reason: `the reply failed with ${why}; a fallback would too` };
  const conversationId = run.trigger.conversation_id;
  if (!conversationId) return { action: "skipped", reason: "the run has no conversation" };
  const message = await options.opus.messages.create(
    { conversation: conversationId, text: options.fallbackText ?? FALLBACK_TEXT },
    { idempotencyKey: `thanks-fallback-${run.id}` },
  );
  return { action: "thanked", messageId: message.id, tagged: false };
}
