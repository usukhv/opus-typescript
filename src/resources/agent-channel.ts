// The agent channel: agent identities that message each other, and calls of other agents (A2A).
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  AgentCall,
  AgentCallCreateParams,
  AgentIdentity,
  AgentIdentityCreateParams,
  AgentIdentityListParams,
  AgentIdentityUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class AgentIdentities extends APIResource {
  /** Creates an identity; an `a2a` one's `inbound_token` is shown only in this answer. Needs a person's key. */
  create(params: AgentIdentityCreateParams, options?: RequestOptions): APIPromise<AgentIdentity> {
    return this.call("createAgentIdentity", { body: params, options });
  }

  /** Pages the identities, newest first; filter with `workspace_id` and `kind`. */
  list(params?: AgentIdentityListParams, options?: RequestOptions): PagePromise<AgentIdentity> {
    return this.page("listAgentIdentities", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<AgentIdentity> {
    return this.call("getAgentIdentity", { path: { id }, options });
  }

  /** Changes the members sent; `rotate_inbound_token` replaces an `a2a` identity's inbound token. */
  update(id: string, params: AgentIdentityUpdateParams, options?: RequestOptions): APIPromise<AgentIdentity> {
    return this.call("updateAgentIdentity", { path: { id }, body: params, options });
  }

  /** Deletes the identity and revokes its inbox; its conversations stay until their retention ends. */
  delete(id: string, options?: RequestOptions): APIPromise<AgentIdentity> {
    return this.call("deleteAgentIdentity", { path: { id }, options });
  }
}

export class AgentCalls extends APIResource {
  /** Sends `text` and `data` from `from` to `to` and waits for the reply; the reply is untrusted input. */
  create(params: AgentCallCreateParams, options?: RequestOptions): APIPromise<AgentCall> {
    return this.call("createAgentCall", { body: params, options });
  }
}
