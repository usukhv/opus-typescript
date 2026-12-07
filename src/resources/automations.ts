// Automation rules: on a comment, message or new conversation whose match holds, the rule's actions run in order.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Automation,
  AutomationCreateParams,
  AutomationListParams,
  AutomationRun,
  AutomationRunListParams,
  AutomationStats,
  AutomationStatsParams,
  AutomationTest,
  AutomationTestParams,
  AutomationUpdateParams,
  AutomationVersion,
  AutomationVersionListParams,
  ReplyToken,
} from "../types.js";
import { APIResource } from "./resource.js";

export class Automations extends APIResource {
  /**
   * Creates a rule: on `on` events (`comment.received`, `message.received`, `conversation.started`) whose `match`
   * holds, its `actions` run in order. The server holds every rule to its limits (one run per person and post on
   * comments, the cooldown on messages, the private reply budget, the 24 hour window, handoffs, the kill switch).
   * `status` is `enabled` by default; try a rule with `test` before you rely on it.
   */
  create(params: AutomationCreateParams, options?: RequestOptions): APIPromise<Automation> {
    return this.call("createAutomation", { body: params, options });
  }

  /** Pages the rules, newest first; filter with `status` and `on`. */
  list(params?: AutomationListParams, options?: RequestOptions): PagePromise<Automation> {
    return this.page("listAutomations", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Automation> {
    return this.call("getAutomation", { path: { id }, options });
  }

  /**
   * Changes the members sent. `on`, `match`, `actions` and `limits` are replaced whole and save a new version;
   * `name`, `description` and `metadata` change the rule in place. Status changes with `enable` and `disable`.
   */
  update(id: string, params: AutomationUpdateParams, options?: RequestOptions): APIPromise<Automation> {
    return this.call("updateAutomation", { path: { id }, body: params, options });
  }

  /** Deletes the rule with its versions and runs; answers with it, `status: deleted`. */
  delete(id: string, options?: RequestOptions): APIPromise<Automation> {
    return this.call("deleteAutomation", { path: { id }, options });
  }

  /** The rule runs on the events that arrive from now on. */
  enable(id: string, options?: RequestOptions): APIPromise<Automation> {
    return this.call("enableAutomation", { path: { id }, options });
  }

  /** The rule stops running; runs in progress finish what they began. */
  disable(id: string, options?: RequestOptions): APIPromise<Automation> {
    return this.call("disableAutomation", { path: { id }, options });
  }

  /**
   * Says what the rule would do on a stored trigger event (`event_id`) or a `sample`, and why, without doing
   * anything: each condition checked, the limit that would stop the run and what each action would do.
   */
  test(id: string, params: AutomationTestParams, options?: RequestOptions): APIPromise<AutomationTest> {
    return this.call("testAutomation", { path: { id }, body: params, options });
  }

  /** Pages the rule's runs of the last 30 days, newest first; filter with `status`. */
  listRuns(id: string, params?: AutomationRunListParams, options?: RequestOptions): PagePromise<AutomationRun> {
    return this.page("listAutomationRuns", { path: { id }, query: params, options });
  }

  /** Counts the rule's runs by status, the skipped ones by reason and each action type by status. */
  stats(id: string, params?: AutomationStatsParams, options?: RequestOptions): APIPromise<AutomationStats> {
    return this.call("getAutomationStats", { path: { id }, query: params, options });
  }

  /** Pages the rule's saved versions, newest first. */
  listVersions(
    id: string,
    params?: AutomationVersionListParams,
    options?: RequestOptions,
  ): PagePromise<AutomationVersion> {
    return this.page("listAutomationVersions", { path: { id }, query: params, options });
  }

  /**
   * Redeems the reply token grant of a run (`reply_grant` of `automation.matched`, from a `notify` action): a reply
   * token of the calling key for the run's conversation, once and before the grant expires. The key needs
   * `inbox:send` and must see the conversation. Events never carry the token; this answer is the only one with it.
   */
  redeemReplyGrant(runId: string, options?: RequestOptions): APIPromise<ReplyToken> {
    return this.call("redeemAutomationReplyGrant", { path: { id: runId }, options });
  }
}
