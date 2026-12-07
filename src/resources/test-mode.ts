import type { APIPromise } from "../core/api-promise.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Account,
  BillingBalance,
  SandboxClaim,
  SandboxClaimParams,
  SimulateBillingBalanceParams,
  SimulateCommentParams,
  SimulatedEvent,
  SimulateFormAnswerParams,
  SimulateLeadParams,
  SimulateInboundSmsParams,
  SimulateMessageParams,
  SimulateMessengerEventParams,
  SmsKeywordResult,
} from "../types.js";
import { APIResource } from "./resource.js";

/**
 * What a platform or a person would do, done on request. Test mode only (an `opus_test_` key); a live key is
 * refused with `test_mode_required`. Each helper goes through the same queue and processing as a real webhook,
 * so the resource and its events follow a moment later; the answer says only what was queued.
 */
export class TestHelpers extends APIResource {
  /** A simulated person writes a text message to a test account. */
  simulateMessage(params: SimulateMessageParams, options?: RequestOptions): APIPromise<SimulatedEvent> {
    return this.call("simulateInboundMessage", { body: params, options });
  }

  /**
   * The person of a chat form session answers the question asked now: `text` as typed, `option` as a tap of its
   * choice (from 0; -1 taps Skip), or `flow_response` for a session asked as a WhatsApp Flow.
   */
  simulateFormAnswer(
    sessionId: string,
    params: SimulateFormAnswerParams,
    options?: RequestOptions,
  ): APIPromise<SimulatedEvent> {
    return this.call("simulateFormAnswer", { path: { id: sessionId }, body: params, options });
  }

  /** A simulated person comments under a post of a test Page or Instagram account. */
  simulateComment(params: SimulateCommentParams, options?: RequestOptions): APIPromise<SimulatedEvent> {
    return this.call("simulateComment", { body: params, options });
  }

  /** A simulated person submits a lead form of a test Page. */
  simulateLead(params: SimulateLeadParams, options?: RequestOptions): APIPromise<SimulatedEvent> {
    return this.call("simulateLead", { body: params, options });
  }

  /** A simulated person answers a Messenger form of a test Page, or ends a Messenger lead ad's questions. */
  simulateMessengerEvent(params: SimulateMessengerEventParams, options?: RequestOptions): APIPromise<SimulatedEvent> {
    return this.call("simulateMessengerEvent", { body: params, options });
  }

  /** Applies an SMS the organization received: STOP opts the number out of SMS, START opts it in again. */
  simulateInboundSms(params: SimulateInboundSmsParams, options?: RequestOptions): APIPromise<SmsKeywordResult> {
    return this.call("simulateInboundSms", { body: params, options });
  }

  /** Moves a test account to `needs_reconnect`, as when the platform stops accepting its credential. */
  disconnectAccount(id: string, options?: RequestOptions): APIPromise<Account> {
    return this.call("simulateAccountDisconnect", { path: { id }, options });
  }

  /** Makes a disconnected test account active again. */
  reconnectAccount(id: string, options?: RequestOptions): APIPromise<Account> {
    return this.call("simulateAccountReconnect", { path: { id }, options });
  }

  /**
   * Gives the test organization a simulated balance: a send that costs more is refused with
   * `insufficient_balance`, nothing is charged. `available: null` removes it.
   */
  simulateBillingBalance(params: SimulateBillingBalanceParams, options?: RequestOptions): APIPromise<BillingBalance> {
    return this.call("simulateBillingBalance", { body: params, options });
  }
}

/**
 * Sandboxes. Creating one needs no key (`POST /v1/sandbox`) and is not a method of this client, which always
 * sends one; claiming one is.
 */
export class Sandbox extends APIResource {
  /**
   * Makes the sandbox the claim token names the test mode of this key's organization. The sandbox's keys are
   * revoked; the answer carries the one new `opus_test_` key, returned only here.
   */
  claim(params: SandboxClaimParams, options?: RequestOptions): APIPromise<SandboxClaim> {
    return this.call("claimSandbox", { body: params, options });
  }
}
