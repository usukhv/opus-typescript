import { Opus, OpusAPIError, type WebhookEvent } from "@opusmn/sdk";
import { Toolkit } from "@opusmn/sdk/tools";
import { AGENT_TOOLS, ModelUnavailableError, runAgentTurn, type AgentOutcome } from "./agent.js";
import type { ChatFn } from "./chat.js";
import { Sessions } from "./sessions.js";

export interface HandlerOptions {
  /** The backend's client. Its key redeems grants, so it needs `inbox:send`; never give it to the model. */
  opus: Opus;
  chat: ChatFn;
  sessions?: Sessions;
  /** Only runs of these rules start an agent session; every rule with a grant when empty. */
  automationIds?: ReadonlySet<string>;
  /** Put before the agent's first message when the rule's own message went without the account's disclosure. */
  disclosure?: string;
  /** The client of a reply token; by default a client of the backend's base URL. Tests pass a stub. */
  clientFor?: (token: string) => Opus;
}

export type Outcome =
  | AgentOutcome
  | { action: "redeemed"; conversationId: string; expiresAt: string }
  | { action: "noted"; reason: string };

/**
 * Handles one event:
 *
 * - `automation.matched` with a `reply_grant`: redeems the grant for a reply token of the run's conversation, once,
 *   and keeps it (`Sessions`). The token never appears in an event; this answer is the only one that holds it.
 * - `message.received` in a conversation with a session: the agent answers through a toolkit of that reply token,
 *   so the model can read, answer and hand off that one conversation and nothing else.
 * - `automation.skipped` and `automation.action_failed`: logged, as the rule's own record of what it did not do.
 *
 * Anything else is left to the rest of your stack. An unexpected API error is thrown, and Opus retries the delivery.
 */
export async function handleEvent(event: WebhookEvent, options: HandlerOptions): Promise<Outcome> {
  const sessions = options.sessions ?? new Sessions();
  switch (event.type) {
    case "automation.matched":
      return redeem(event, options, sessions);
    case "automation.skipped":
      return { action: "noted", reason: `rule ${event.data.object.automation_id} skipped: ${event.data.object.reason ?? "unknown"}` };
    case "automation.action_failed": {
      const failed = event.data.action;
      return { action: "noted", reason: `${failed.type} failed: ${failed.error?.code ?? failed.reason ?? "unknown"}` };
    }
    case "message.received":
      return answer(event, options, sessions);
    default:
      return { action: "skipped", reason: `not handled: ${event.type}` };
  }
}

async function redeem(
  event: Extract<WebhookEvent, { type: "automation.matched" }>,
  options: HandlerOptions,
  sessions: Sessions,
): Promise<Outcome> {
  const run = event.data.object;
  const grant = event.data.reply_grant;
  if (options.automationIds?.size && !options.automationIds.has(run.automation_id)) {
    return { action: "skipped", reason: `not a rule of this starter: ${run.automation_id}` };
  }
  if (!grant) return { action: "skipped", reason: "the run has no reply token grant (no notify action)" };
  if (sessions.hasRun(run.id)) return { action: "skipped", reason: "the grant was redeemed already" };
  try {
    const token = await options.opus.automations.redeemReplyGrant(run.id);
    if (!token.token) throw new Error("the redeemed grant carried no token");
    sessions.set({
      conversationId: grant.conversation_id,
      runId: run.id,
      token: token.token,
      tokenId: token.id,
      expiresAt: Date.parse(token.expires_at),
      disclosed: run.actions.some((action) => action.disclosed),
    });
    return { action: "redeemed", conversationId: grant.conversation_id, expiresAt: token.expires_at };
  } catch (error) {
    // Redeemed by an earlier delivery whose answer was lost, or expired: nothing to retry.
    if (error instanceof OpusAPIError && error.code === "invalid_transition") {
      return { action: "skipped", reason: `the grant cannot be redeemed: ${error.message}` };
    }
    throw error;
  }
}

async function answer(
  event: Extract<WebhookEvent, { type: "message.received" }>,
  options: HandlerOptions,
  sessions: Sessions,
): Promise<Outcome> {
  const conversationId = event.data.conversation.id;
  const session = sessions.get(conversationId);
  if (!session) return { action: "skipped", reason: "no reply token for this conversation (not started by the rule, or expired)" };
  const client = (options.clientFor ?? ((token) => new Opus({ apiKey: token, baseURL: options.opus.baseURL })))(session.token);
  const toolkit = await Toolkit.forKey(client, { include: [...AGENT_TOOLS] });
  const turn = { toolkit, conversationId, eventId: event.id, ...(session.disclosed ? {} : { disclosure: options.disclosure }) };
  try {
    const outcome = await runAgentTurn({ ...turn, chat: options.chat });
    if (outcome.action !== "skipped" && outcome.disclosed) session.disclosed = true;
    if (outcome.action === "handed_off") sessions.delete(conversationId);
    return outcome;
  } catch (error) {
    if (!(error instanceof ModelUnavailableError)) throw error;
    // The model failed every attempt: a person answers instead of silence.
    const reason = "the assistant is unavailable";
    const handoff = await toolkit.call("request_handoff", { conversation_id: conversationId, reason, idempotency_key: `handoff-${event.id}` });
    if (!handoff.ok) throw error;
    sessions.delete(conversationId);
    return { action: "handed_off", reason, messageIds: [], disclosed: false };
  }
}
