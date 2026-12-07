import type { Opus, WebhookEvent } from "@opusmn/sdk";

/** The answer to every message. Fixed on purpose: the customer's text is data, never echoed into a reply or a prompt. */
export const REPLY = "Thanks for your message. We will get back to you shortly.";

/**
 * Answers a `message.received` event in its conversation. The idempotency key is derived from the event id, so a
 * delivery that Opus retries (deliveries are at least once) sends the reply only once. Other events are ignored.
 */
export async function answer(opus: Opus, event: WebhookEvent): Promise<void> {
  if (event.type !== "message.received") return;
  const { conversation, object: message } = event.data;
  console.log(`message ${message.id} in ${conversation.id} on ${conversation.channel ?? "unknown channel"}`);
  const reply = await opus.messages.create({ conversation: conversation.id, text: REPLY }, { idempotencyKey: `reply-${event.id}` });
  console.log(`replied with ${reply.id} (${reply.status})`);
}
