// Agent primitives that are not a conversation or a message: the organization's kill switch and reply tokens.
import type { APIPromise } from "../core/api-promise.js";
import type { RequestOptions } from "../core/transport.js";
import type { AgentControls, AgentsPauseParams, ReplyToken, ReplyTokenCreateParams } from "../types.js";
import { APIResource } from "./resource.js";

export class Agents extends APIResource {
  /** Whether the organization's agents are paused, since when and why. */
  retrieve(options?: RequestOptions): APIPromise<AgentControls> {
    return this.call("getAgentControls", { options });
  }

  /**
   * The kill switch: every key of kind `agent` (and its reply tokens) is refused on sends with `agents_paused`
   * until `resume`. Organization keys of kind standard only.
   */
  pause(params: AgentsPauseParams, options?: RequestOptions): APIPromise<AgentControls> {
    return this.call("pauseAgents", { body: params, options });
  }

  /** Lets the agent keys send again. */
  resume(options?: RequestOptions): APIPromise<AgentControls> {
    return this.call("resumeAgents", { options });
  }
}

export class ReplyTokens extends APIResource {
  /**
   * Issues a token for one conversation (`expires_in` 60 to 86400 seconds, 3600 by default): it may only read
   * that conversation, send to it and hand it off, and counts against the issuing key's caps. The answer is the
   * only one that holds `token`.
   */
  create(conversationId: string, params?: ReplyTokenCreateParams, options?: RequestOptions): APIPromise<ReplyToken> {
    return this.call("createReplyToken", { path: { id: conversationId }, body: params, options });
  }

  /** Ends a reply token at once. */
  revoke(id: string, options?: RequestOptions): APIPromise<ReplyToken> {
    return this.call("revokeReplyToken", { path: { id }, options });
  }
}
