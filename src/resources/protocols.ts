// Protocol management and the connections hub (PR4).
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Connection,
  ConnectionListParams,
  Protocol,
  ProtocolList,
  ProtocolListParams,
  UpdateProtocolParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/**
 * Which protocols (REST, GraphQL, MCP, SSE, WebSocket, webhooks) the organization or a workspace takes. A change is
 * honoured by every API and stream process within 2 seconds; requests over a protocol that is off answer
 * `403 protocol_disabled`.
 */
export class Protocols extends APIResource {
  /** Every protocol as it applies to the organization, or to one workspace with `workspace_id`. */
  list(params?: ProtocolListParams, options?: RequestOptions): APIPromise<ProtocolList> {
    return this.call("listProtocols", { query: params, options });
  }

  /** Turns a protocol on or off or sets its browser origins; `inherit: true` drops a workspace's own setting. */
  update(protocol: string, params: UpdateProtocolParams, options?: RequestOptions): APIPromise<Protocol> {
    return this.call("updateProtocol", { path: { protocol }, body: params, options });
  }
}

/** Every connection of the organization in one list: accounts, webhook endpoints, AI tools, API keys, domains. */
export class Connections extends APIResource {
  /** Pages the connections newest first, each with its `status`; filter by `kind` or `workspace_id`. */
  list(params?: ConnectionListParams, options?: RequestOptions): PagePromise<Connection> {
    return this.page("listConnections", { query: params, options });
  }
}
