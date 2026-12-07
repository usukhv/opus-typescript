// SMS: messages (asynchronous: 202 with the message `queued`), the estimate, senders and the opt-out list.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import { pollUntil, type WaitOptions } from "../core/poll.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  SmsEstimate,
  SmsEstimateParams,
  SmsMessage,
  SmsMessageListParams,
  SmsOptOut,
  SmsOptOutAddParams,
  SmsOptOutListParams,
  SmsOtp,
  SmsOtpSendParams,
  SmsOtpVerifyParams,
  SmsSendParams,
  SmsSenderList,
} from "../types.js";
import { APIResource } from "./resource.js";

/** Statuses after which the hand-over to the operator is over. An unknown (newer) status keeps the wait going. */
const FINAL_SMS_STATUSES: ReadonlySet<string> = new Set(["sent", "delivered", "failed"]);

export class SmsMessages extends APIResource {
  /**
   * Queues one SMS. Resolves with the message as the API answered (`202`), `status: queued`; follow it with
   * the `sms.message.*` webhooks, `retrieve` or `waitFor`.
   */
  send(params: SmsSendParams, options?: RequestOptions): APIPromise<SmsMessage> {
    return this.call("sendSms", { body: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<SmsMessage> {
    return this.call("getSmsMessage", { path: { id }, options });
  }

  /** Pages the SMS messages; filter with `workspace_id`, `status` and `to`. */
  list(params?: SmsMessageListParams, options?: RequestOptions): PagePromise<SmsMessage> {
    return this.page("listSmsMessages", { query: params, options });
  }

  /**
   * Polls the message until it is `sent` (handed to the operator), `delivered` or `failed`. A failed message
   * is returned, not thrown: check `status` and `last_error`. To wait for the delivery report pass
   * `until: (m) => m.status === "delivered" || m.status === "failed"`. A message with a later `send_at` stays
   * `queued` until then. Rejects with `OpusWaitTimeoutError` when the time runs out.
   */
  waitFor(id: string, wait: WaitOptions<SmsMessage> = {}, initial?: SmsMessage): Promise<SmsMessage> {
    return pollUntil(
      {
        load: (options) => this.retrieve(id, options),
        done: (message) => FINAL_SMS_STATUSES.has(message.status),
        describe: (message) => `SMS ${id} (status ${message.status})`,
        initial,
      },
      wait,
    );
  }

  /** `send`, then `waitFor` the result. `options` apply to the send. */
  async sendAndWait(
    params: SmsSendParams,
    wait: WaitOptions<SmsMessage> = {},
    options: RequestOptions = {},
  ): Promise<SmsMessage> {
    const signal = options.signal ?? wait.signal;
    const message = await this.send(params, signal ? { ...options, signal } : options);
    return this.waitFor(message.id, wait, message);
  }
}

export class SmsSenders extends APIResource {
  /** The senders registered for the organization. Always one page. */
  list(options?: RequestOptions): APIPromise<SmsSenderList> {
    return this.call("listSmsSenders", { options });
  }
}

export class SmsOptOuts extends APIResource {
  /** Puts a number on the organization's opt-out list; no SMS goes to it afterwards. */
  add(params: SmsOptOutAddParams, options?: RequestOptions): APIPromise<SmsOptOut> {
    return this.call("addSmsOptOut", { body: params, options });
  }

  list(params?: SmsOptOutListParams, options?: RequestOptions): PagePromise<SmsOptOut> {
    return this.page("listSmsOptOuts", { query: params, options });
  }

  remove(id: string, options?: RequestOptions): APIPromise<SmsOptOut> {
    return this.call("removeSmsOptOut", { path: { id }, options });
  }
}

export class SmsOtps extends APIResource {
  /**
   * Sends a fresh one-time code to the number. Resolves with the code's record (`202`), never the code; a newer
   * code cancels the older one, and a number gets at most 3 codes in 10 minutes.
   */
  send(params: SmsOtpSendParams, options?: RequestOptions): APIPromise<SmsOtp> {
    return this.call("sendSmsOtp", { body: params, options });
  }

  /** Checks a code (by the record's `id`, or the newest code of `to`): `verified` is true when it matched. */
  verify(params: SmsOtpVerifyParams, options?: RequestOptions): APIPromise<SmsOtp> {
    return this.call("verifySmsOtp", { body: params, options });
  }
}

export class Sms extends APIResource {
  readonly messages: SmsMessages;
  readonly senders: SmsSenders;
  readonly optOuts: SmsOptOuts;
  /** One-time codes: Opus generates the code, sends it and checks it; it is never returned. */
  readonly otp: SmsOtps;

  constructor(transport: Transport) {
    super(transport);
    this.messages = new SmsMessages(transport);
    this.senders = new SmsSenders(transport);
    this.optOuts = new SmsOptOuts(transport);
    this.otp = new SmsOtps(transport);
  }

  /** Encoding and segments of a text, without sending or counting anything. */
  estimate(params: SmsEstimateParams, options?: RequestOptions): APIPromise<SmsEstimate> {
    return this.call("estimateSms", { body: params, options });
  }
}
