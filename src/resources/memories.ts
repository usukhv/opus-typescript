// Agent memory: what a hosted agent or a workspace remembers, proposed by agents and decided by people.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  AgentMemory,
  AgentMemoryCreateParams,
  AgentMemoryDecideParams,
  AgentMemoryListParams,
  AgentMemoryUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/**
 * Memories of the hosted agents and workspaces. There is no automatic learning: an agent key only proposes, and a
 * proposal enters no prompt until a person activates or pins it with `decide`.
 */
export class AgentMemories extends APIResource {
  /**
   * Proposes a memory (`status` `proposed`) for a person to review; a person's key with `agents:write` may write it
   * `active` or `pinned` at once. Scope `agent` (the default) is one hosted agent's, `workspace` every agent's.
   */
  create(params: AgentMemoryCreateParams, options?: RequestOptions): APIPromise<AgentMemory> {
    return this.call("createAgentMemory", { body: params, options });
  }

  /** Pages the memories the key sees, newest first; `status: "proposed"` is the review queue. */
  list(params?: AgentMemoryListParams, options?: RequestOptions): PagePromise<AgentMemory> {
    return this.page("listAgentMemories", { query: params, options });
  }

  /** One memory (`mem_...`). */
  retrieve(id: string, options?: RequestOptions): APIPromise<AgentMemory> {
    return this.call("getAgentMemory", { path: { id }, options });
  }

  /** A person changes the `body`, `trusted` or `expires_at` (`null` removes it) of a memory that is not rejected. */
  update(id: string, params: AgentMemoryUpdateParams, options?: RequestOptions): APIPromise<AgentMemory> {
    return this.call("updateAgentMemory", { path: { id }, body: params, options });
  }

  /** A person deletes a memory; the answer has `status` `deleted`. */
  delete(id: string, options?: RequestOptions): APIPromise<AgentMemory> {
    return this.call("deleteAgentMemory", { path: { id }, options });
  }

  /** A person decides: `activate`, `pin` (a standing rule) or `reject`, optionally with an edited `body`. */
  decide(id: string, params: AgentMemoryDecideParams, options?: RequestOptions): APIPromise<AgentMemory> {
    return this.call("decideAgentMemory", { path: { id }, body: params, options });
  }
}
