// Broadcasts: one message to an audience of contacts on one account, with a dry run and approval for agents.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Broadcast,
  BroadcastCreateParams,
  BroadcastDryRun,
  BroadcastListParams,
  BroadcastRecipient,
  BroadcastRecipientListParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class Broadcasts extends APIResource {
  /**
   * Creates a broadcast: one message to each contact of `audience` (a segment, tags, a filter or a list) on
   * `account`, now or at `send_at`. The server skips everyone a platform rule or a consent record excludes and never
   * uses `human_agent`. A broadcast of an agent key waits for a person's approval (`pending_approval`).
   */
  create(params: BroadcastCreateParams, options?: RequestOptions): APIPromise<Broadcast> {
    return this.call("createBroadcast", { body: params, options });
  }

  /**
   * Says what a broadcast with these parameters would do now, storing and sending nothing: the contacts by decision
   * (`eligible`, `opted_out`, `outside_window`, ...), a sample and the cost in messages and SMS segments.
   */
  dryRun(params: BroadcastCreateParams, options?: RequestOptions): APIPromise<BroadcastDryRun> {
    return this.call("dryRunBroadcast", { body: params, options });
  }

  /** Pages the broadcasts, newest first, each with its counts; filter with `status`. */
  list(params?: BroadcastListParams, options?: RequestOptions): PagePromise<Broadcast> {
    return this.page("listBroadcasts", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Broadcast> {
    return this.call("getBroadcast", { path: { id }, options });
  }

  /** Pages the recipients of a started broadcast with each one's outcome and message status. */
  listRecipients(
    id: string,
    params?: BroadcastRecipientListParams,
    options?: RequestOptions,
  ): PagePromise<BroadcastRecipient> {
    return this.page("listBroadcastRecipients", {
      path: { id },
      query: params,
      options,
    });
  }

  /** Stops a broadcast that has not ended: no pending recipient gets it any more. */
  cancel(id: string, options?: RequestOptions): APIPromise<Broadcast> {
    return this.call("cancelBroadcast", { path: { id }, options });
  }

  /** Schedules a broadcast that waits for approval; only a person's key approves, never the one that created it. */
  approve(id: string, options?: RequestOptions): APIPromise<Broadcast> {
    return this.call("approveBroadcast", { path: { id }, options });
  }
}
