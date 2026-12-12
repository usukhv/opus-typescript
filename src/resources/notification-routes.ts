// Notification routes: a Slack or Teams channel that gets a workspace's approval and handoff cards.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  NotificationRoute,
  NotificationRouteCreateParams,
  NotificationRouteListParams,
  NotificationRouteUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class NotificationRoutes extends APIResource {
  /**
   * Sends a workspace's approval cards (Approve, Edit, Reject) and handoff cards (Take over) to a channel of one of
   * its own Slack or Teams accounts: `channel_ref` is a Slack (`C...`) or Teams (`19:...@thread.tacv2`) channel id;
   * `agent_ids` keeps only the approvals of those hosted agents.
   */
  create(params: NotificationRouteCreateParams, options?: RequestOptions): APIPromise<NotificationRoute> {
    return this.call("createNotificationRoute", { body: params, options });
  }

  /** Pages the routes the key sees, newest first; filter by `workspace_id` and `account_id`. */
  list(params?: NotificationRouteListParams, options?: RequestOptions): PagePromise<NotificationRoute> {
    return this.page("listNotificationRoutes", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<NotificationRoute> {
    return this.call("getNotificationRoute", { path: { id }, options });
  }

  /** Changes the channel, the kinds or the agent filter (`agent_ids: null` drops it); a route keeps its account. */
  update(id: string, params: NotificationRouteUpdateParams, options?: RequestOptions): APIPromise<NotificationRoute> {
    return this.call("updateNotificationRoute", { path: { id }, body: params, options });
  }

  /** Stops new cards to the channel; cards it posted stay and are still updated after a decision. */
  delete(id: string, options?: RequestOptions): APIPromise<NotificationRoute> {
    return this.call("deleteNotificationRoute", { path: { id }, options });
  }
}
