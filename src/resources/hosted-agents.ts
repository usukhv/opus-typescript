// Hosted agents: agents defined as data that Opus runs on messages, comments and leads, and their runs.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  AgentEval,
  AgentEvalCreateParams,
  AgentEvalListParams,
  AgentEvalRun,
  AgentEvalRunListParams,
  AgentRun,
  AgentRunListParams,
  HostedAgent,
  HostedAgentCreateParams,
  HostedAgentListParams,
  HostedAgentUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class HostedAgents extends APIResource {
  /** Creates an agent: `mode` suggest drafts replies a person approves, auto sends them. Needs a person's key. */
  create(params: HostedAgentCreateParams, options?: RequestOptions): APIPromise<HostedAgent> {
    return this.call("createHostedAgent", { body: params, options });
  }

  /** Pages the agents, newest first; filter with `workspace_id` and `status`. */
  list(params?: HostedAgentListParams, options?: RequestOptions): PagePromise<HostedAgent> {
    return this.page("listHostedAgents", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<HostedAgent> {
    return this.call("getHostedAgent", { path: { id }, options });
  }

  /** Changes the members sent; the objects merge over their current value. */
  update(id: string, params: HostedAgentUpdateParams, options?: RequestOptions): APIPromise<HostedAgent> {
    return this.call("updateHostedAgent", { path: { id }, body: params, options });
  }

  /** Deletes the agent and revokes its key; its runs stay until their retention ends. */
  delete(id: string, options?: RequestOptions): APIPromise<HostedAgent> {
    return this.call("deleteHostedAgent", { path: { id }, options });
  }

  /** Pages the agent's runs, newest first, without their steps. */
  listRuns(id: string, params?: AgentRunListParams, options?: RequestOptions): PagePromise<AgentRun> {
    return this.page("listHostedAgentRuns", { path: { id }, query: params, options });
  }

  /** Stores an eval set of the agent: test questions with what each answer must do. Needs a person's key. */
  createEval(id: string, params: AgentEvalCreateParams, options?: RequestOptions): APIPromise<AgentEval> {
    return this.call("createAgentEval", { path: { id }, body: params, options });
  }

  /** Pages the agent's eval sets, newest first. */
  listEvals(id: string, params?: AgentEvalListParams, options?: RequestOptions): PagePromise<AgentEval> {
    return this.page("listAgentEvals", { path: { id }, query: params, options });
  }
}

export class AgentEvals extends APIResource {
  retrieve(id: string, options?: RequestOptions): APIPromise<AgentEval> {
    return this.call("getAgentEval", { path: { id }, options });
  }

  /** Deletes the eval set with its runs. */
  delete(id: string, options?: RequestOptions): APIPromise<AgentEval> {
    return this.call("deleteAgentEval", { path: { id }, options });
  }

  /** Starts a run: every question answered once by the agent's model and graded (202, queued). */
  run(id: string, options?: RequestOptions): APIPromise<AgentEvalRun> {
    return this.call("startAgentEvalRun", { path: { id }, options });
  }

  /** Pages the set's runs, newest first, without their results. */
  listRuns(id: string, params?: AgentEvalRunListParams, options?: RequestOptions): PagePromise<AgentEvalRun> {
    return this.page("listAgentEvalRuns", { path: { id }, query: params, options });
  }
}

export class AgentEvalRuns extends APIResource {
  /** One eval run with the result of each question. */
  retrieve(id: string, options?: RequestOptions): APIPromise<AgentEvalRun> {
    return this.call("getAgentEvalRun", { path: { id }, options });
  }
}

export class AgentRuns extends APIResource {
  /** One run with its steps. */
  retrieve(id: string, options?: RequestOptions): APIPromise<AgentRun> {
    return this.call("getHostedAgentRun", { path: { id }, options });
  }
}
