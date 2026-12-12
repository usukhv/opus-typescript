import type { APIPromise } from "../core/api-promise.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  AnalyticsAutomationBucketList,
  AnalyticsAutomationsParams,
  AnalyticsBroadcastBucketList,
  AnalyticsBroadcastsParams,
  AnalyticsMessageBucketList,
  AnalyticsMessagesParams,
  AnalyticsOutcomeBucketList,
  AnalyticsOutcomesParams,
  AnalyticsProtocolBucketList,
  AnalyticsProtocolsParams,
  AnalyticsRequestBucketList,
  AnalyticsRequestsParams,
  AnalyticsSummary,
  AnalyticsSummaryParams,
  AnalyticsWebhookEndpointTotalsList,
  AnalyticsWebhooksParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/**
 * Hourly and daily rollups of the organization's own traffic. Every method takes `since`, `until` and
 * `granularity` (`hour` or `day`) and answers in one page; the answer says how far the rollups reach.
 */
export class Analytics extends APIResource {
  /** The totals of a range: requests with latency and top error codes (of one key with `api_key_id`), messages, webhook deliveries. */
  summary(params?: AnalyticsSummaryParams, options?: RequestOptions): APIPromise<AnalyticsSummary> {
    return this.call("getAnalyticsSummary", { query: params, options });
  }

  /** API requests per bucket, by status class with latency; filter by key or workspace, group by `api_key` or `error_code`. */
  requests(params?: AnalyticsRequestsParams, options?: RequestOptions): APIPromise<AnalyticsRequestBucketList> {
    return this.call("listAnalyticsRequests", { query: params, options });
  }

  /** Messages per bucket, inbound and outbound by status; filter by channel or workspace. */
  messages(params?: AnalyticsMessagesParams, options?: RequestOptions): APIPromise<AnalyticsMessageBucketList> {
    return this.call("listAnalyticsMessages", { query: params, options });
  }

  /** The delivery totals of every webhook endpoint over the range, one entry per endpoint with deliveries. */
  webhooks(params?: AnalyticsWebhooksParams, options?: RequestOptions): APIPromise<AnalyticsWebhookEndpointTotalsList> {
    return this.call("listAnalyticsWebhooks", { query: params, options });
  }

  /** Automation rule runs per bucket: matched, skipped by reason, messages queued, failed actions; one rule with `automation_id`, each rule with `group_by: "automation"`. */
  automations(params?: AnalyticsAutomationsParams, options?: RequestOptions): APIPromise<AnalyticsAutomationBucketList> {
    return this.call("listAnalyticsAutomations", { query: params, options });
  }

  /** Broadcast recipients per bucket: queued, skipped by reason, failed by code, messages by status; one broadcast with `broadcast_id`, each with `group_by: "broadcast"`. */
  broadcasts(params?: AnalyticsBroadcastsParams, options?: RequestOptions): APIPromise<AnalyticsBroadcastBucketList> {
    return this.call("listAnalyticsBroadcasts", { query: params, options });
  }

  /** Conversation outcomes per bucket: resolved and handed off by who, abandoned, reopened, their rates and the resolutions' cost. */
  outcomes(params?: AnalyticsOutcomesParams, options?: RequestOptions): APIPromise<AnalyticsOutcomeBucketList> {
    return this.call("listAnalyticsOutcomes", { query: params, options });
  }

  /** Requests per bucket and protocol (`rest`, `mcp`, `graphql`; `sse` and `websocket` count per connection). */
  protocols(params?: AnalyticsProtocolsParams, options?: RequestOptions): APIPromise<AnalyticsProtocolBucketList> {
    return this.call("listAnalyticsProtocols", { query: params, options });
  }
}
