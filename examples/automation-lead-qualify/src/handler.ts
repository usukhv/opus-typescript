import { OpusAPIError, type Contact, type Opus, type WebhookEvent } from "@opusmn/sdk";
import {
  CLOSING,
  QUESTIONS,
  nextStage,
  parseAnswer,
  quickReplies,
  summary,
  tagsOf,
  type AskedStage,
  type LeadAnswers,
  type Question,
} from "./questions.js";
import { renderForSms } from "./sms.js";

export interface HandlerOptions {
  /** The backend's client: `inbox:read`, `inbox:send` and `contacts:write`. */
  opus: Opus;
  /** The starter's rules (`metadata.starter: lead-qualify`); runs of other rules are left alone. */
  ruleIds: ReadonlySet<string>;
}

export type Outcome =
  | { action: "asked"; stage: AskedStage; reasked: boolean }
  | { action: "finished"; tags: string[]; reason: string }
  | { action: "handed_off"; reason: string }
  | { action: "skipped"; reason: string };

/** Refusals that end the delivery: the API refused on purpose, and a retry would be refused the same way. */
const FINAL_CODES = new Set(["conversation_handed_off", "agents_paused", "conversation_cap_exceeded", "outside_window"]);

const ASKED = new Set<string>(["name", "interest", "budget", "timeline"]);
const isAsked = (stage: unknown): stage is AskedStage => typeof stage === "string" && ASKED.has(stage);

/**
 * Handles one event. The flow's state is the person's contact fields, so the server keeps nothing:
 *
 * - `automation.matched` of a starter rule (a keyword, or the link with `ref=lead`): asks the first question and
 *   sets `lead_stage: name` and `lead_last_message` to the message that triggered the rule.
 * - `message.received` from a contact with a `lead_stage` in progress: reads the answer, stores it in its field,
 *   asks the next question; after the last one tags the contact (`hot_lead` or `nurture`), thanks the person and
 *   hands the conversation to a person with a summary.
 *
 * A message whose id is `lead_last_message` was handled already: the trigger message (whichever of it and its run
 * arrives first) and a retried delivery are never taken for an answer. Every send carries an idempotency key of
 * the run or message, and the fields are written last, so a delivery that fails half way is repeated safely.
 */
export async function handleEvent(event: WebhookEvent, options: HandlerOptions): Promise<Outcome> {
  try {
    if (event.type === "automation.matched") return await start(event, options);
    if (event.type === "message.received") return await answer(event, options);
    return { action: "skipped", reason: `not handled: ${event.type}` };
  } catch (error) {
    if (error instanceof OpusAPIError && error.code && FINAL_CODES.has(error.code)) {
      return { action: "skipped", reason: `${error.code}: ${error.hint ?? error.message}` };
    }
    throw error;
  }
}

interface Channel {
  /** Quick replies can be tapped and come back as messages (Messenger, Instagram, WhatsApp). */
  quickReplies: boolean;
}

/** Whether the starter may write now: not when a person has the conversation or no text can be sent. */
async function channelOf(opus: Opus, conversationId: string): Promise<Channel | string> {
  const context = await opus.conversations.context(conversationId, { messages: 1 });
  if (context.handoff?.state === "human") return "a person has the conversation";
  if (!context.capabilities.can_send || !context.capabilities.allowed.includes("text")) {
    return `cannot send text now: ${context.capabilities.reason ?? context.capabilities.window.state}`;
  }
  // Telegram renders quick replies as an inline keyboard whose taps do not come back as messages yet.
  const tappable = context.capabilities.allowed.includes("quick_replies") && context.conversation.channel !== "telegram";
  return { quickReplies: tappable };
}

async function ask(opus: Opus, conversationId: string, question: Question, channel: Channel, reask: boolean, idempotencyKey: string) {
  const options = channel.quickReplies && question.options.length > 0;
  // Without quick replies (SMS, Telegram) the options are numbered lines answered with a digit.
  const base = channel.quickReplies ? question.text : renderForSms(question);
  const text = reask && (channel.quickReplies || !question.options.length) ? question.hint : base;
  await opus.messages.create(
    { conversation: conversationId, text, ...(options ? { quick_replies: quickReplies(question) } : {}) },
    { idempotencyKey },
  );
}

const CLEARED = { lead_name: null, lead_interest: null, lead_budget: null, lead_timeline: null, lead_reasked: null };

async function start(event: Extract<WebhookEvent, { type: "automation.matched" }>, { opus, ruleIds }: HandlerOptions): Promise<Outcome> {
  const run = event.data.object;
  if (!ruleIds.has(run.automation_id)) return { action: "skipped", reason: `not a rule of this starter: ${run.automation_id}` };
  const { contact_id: contactId, conversation_id: conversationId, message_id: messageId } = run.trigger;
  if (!contactId || !conversationId || !messageId) return { action: "skipped", reason: "the run names no contact, conversation or message" };
  const contact = await opus.contacts.retrieve(contactId);
  if (isAsked(contact.fields.lead_stage)) return { action: "skipped", reason: `already qualifying (${contact.fields.lead_stage})` };
  const channel = await channelOf(opus, conversationId);
  if (typeof channel === "string") return { action: "skipped", reason: channel };
  await ask(opus, conversationId, QUESTIONS.name, channel, false, `ask-${run.id}`);
  await opus.contacts.update(contactId, { fields: { ...CLEARED, lead_stage: "name", lead_last_message: messageId } });
  return { action: "asked", stage: "name", reasked: false };
}

function answersOf(contact: Contact): LeadAnswers {
  const read = (key: string) => (typeof contact.fields[key] === "string" ? (contact.fields[key] as string) : undefined);
  const answers: LeadAnswers = {};
  for (const [name, key] of [["name", "lead_name"], ["interest", "lead_interest"], ["budget", "lead_budget"], ["timeline", "lead_timeline"]] as const) {
    const value = read(key);
    if (value !== undefined) answers[name] = value;
  }
  return answers;
}

async function answer(event: Extract<WebhookEvent, { type: "message.received" }>, { opus }: HandlerOptions): Promise<Outcome> {
  const message = event.data.object;
  const conversationId = event.data.conversation.id;
  const contactId = event.data.conversation.participant.contact_id;
  if (!contactId) return { action: "skipped", reason: "the message has no contact" };
  const contact = await opus.contacts.retrieve(contactId);
  const stage = contact.fields.lead_stage;
  if (!isAsked(stage)) return { action: "skipped", reason: "not qualifying" };
  if (contact.fields.lead_last_message === message.id) return { action: "skipped", reason: "handled already" };
  const channel = await channelOf(opus, conversationId);
  if (typeof channel === "string") return { action: "skipped", reason: channel };

  const question = QUESTIONS[stage];
  const payload = message.entry_point?.type === "quick_reply" ? message.entry_point.ref : null;
  const value = parseAnswer(question, { text: message.text, payload });
  const handled = { lead_last_message: message.id };

  if (value === undefined) {
    if (contact.fields.lead_reasked !== true) {
      await ask(opus, conversationId, question, channel, true, `ask-${message.id}`);
      await opus.contacts.update(contactId, { fields: { ...handled, lead_reasked: true } });
      return { action: "asked", stage, reasked: true };
    }
    const reason = `Could not read the answer to the ${stage} question. ${summary(answersOf(contact))}`.slice(0, 500);
    await opus.conversations.handoff(conversationId, { reason }, { idempotencyKey: `handoff-${message.id}` });
    await opus.contacts.update(contactId, { fields: { ...handled, lead_stage: "done", lead_reasked: null } });
    return { action: "handed_off", reason };
  }

  const fields = { ...handled, [question.field]: value, lead_reasked: null };
  const next = nextStage(stage);
  if (next !== "done") {
    await ask(opus, conversationId, QUESTIONS[next], channel, false, `ask-${message.id}`);
    await opus.contacts.update(contactId, { fields: { ...fields, lead_stage: next } });
    return { action: "asked", stage: next, reasked: false };
  }

  const answers: LeadAnswers = { ...answersOf(contact), [stage]: value };
  const tags = tagsOf(answers);
  const reason = summary(answers);
  await opus.contacts.addTags(contactId, { tags });
  await opus.messages.create({ conversation: conversationId, text: CLOSING }, { idempotencyKey: `close-${message.id}` });
  await opus.conversations.handoff(conversationId, { reason }, { idempotencyKey: `handoff-${message.id}` });
  await opus.contacts.update(contactId, { fields: { ...fields, lead_stage: "done" } });
  return { action: "finished", tags, reason };
}
