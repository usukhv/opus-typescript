// Hosted agents: agents defined as data that Opus runs on messages, comments and leads, and their runs.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  AgentApprovalStats,
  AgentApprovalStatsParams,
  AgentEval,
  AgentEvalCreateParams,
  AgentEvalListParams,
  AgentEvalRun,
  AgentEvalRunListParams,
  AgentRun,
  AgentRunListParams,
  AgentSchedule,
  AgentScheduleCreateParams,
  AgentScheduleListParams,
  AgentScheduleUpdateParams,
  AgentSuggestion,
  AgentSuggestionAcceptParams,
  AgentSuggestionListParams,
  HostedAgent,
  HostedAgentCreateParams,
  HostedAgentListParams,
  HostedAgentEmployParams,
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

  /** Pauses, resumes or dismisses an AI employee; a dismissed agent stays dismissed. */
  employ(id: string, params: HostedAgentEmployParams, options?: RequestOptions): APIPromise<HostedAgent> {
    return this.call("employHostedAgent", { path: { id }, body: params, options });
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

  /**
   * Counts P3's decisions per topic since `since` (30 days by default) and how many scored replies `threshold` would
   * have sent, to move a topic from approve to auto on data.
   */
  approvalStats(id: string, params?: AgentApprovalStatsParams, options?: RequestOptions): APIPromise<AgentApprovalStats> {
    return this.call("getHostedAgentApprovalStats", { path: { id }, query: params, options });
  }

  /** Stores an eval set of the agent: test questions with what each answer must do. Needs a person's key. */
  createEval(id: string, params: AgentEvalCreateParams, options?: RequestOptions): APIPromise<AgentEval> {
    return this.call("createAgentEval", { path: { id }, body: params, options });
  }

  /** Pages the agent's eval sets, newest first. */
  listEvals(id: string, params?: AgentEvalListParams, options?: RequestOptions): PagePromise<AgentEval> {
    return this.page("listAgentEvals", { path: { id }, query: params, options });
  }

  /**
   * Stores a schedule of an agent whose `triggers` hold `schedule`: a five field `cron` in an IANA `timezone`, the
   * contacts each slot runs for (`target`) and the task each run carries (`prompt`). At most 20 per agent.
   */
  createSchedule(id: string, params: AgentScheduleCreateParams, options?: RequestOptions): APIPromise<AgentSchedule> {
    return this.call("createAgentSchedule", { path: { id }, body: params, options });
  }

  /** Pages the agent's schedules, newest first. */
  listSchedules(id: string, params?: AgentScheduleListParams, options?: RequestOptions): PagePromise<AgentSchedule> {
    return this.page("listAgentSchedules", { path: { id }, query: params, options });
  }

  /**
   * Pages the suggestions of the agent's daily review, newest first: `guidance`, `eval_case` and `knowledge_gap`
   * from the drafts people edited or rejected; filter by `status`.
   */
  listSuggestions(
    id: string,
    params?: AgentSuggestionListParams,
    options?: RequestOptions,
  ): PagePromise<AgentSuggestion> {
    return this.page("listAgentSuggestions", { path: { id }, query: params, options });
  }
}

export class AgentSchedules extends APIResource {
  retrieve(id: string, options?: RequestOptions): APIPromise<AgentSchedule> {
    return this.call("getAgentSchedule", { path: { id }, options });
  }

  /** Changes the members sent; a change sets the next slot from now (`enabled: false` clears it), `target` is whole. */
  update(id: string, params: AgentScheduleUpdateParams, options?: RequestOptions): APIPromise<AgentSchedule> {
    return this.call("updateAgentSchedule", { path: { id }, body: params, options });
  }

  /** Deletes the schedule; its runs stay until their retention ends. */
  delete(id: string, options?: RequestOptions): APIPromise<AgentSchedule> {
    return this.call("deleteAgentSchedule", { path: { id }, options });
  }
}

export class AgentSuggestions extends APIResource {
  /** One suggestion; an open `guidance` one with `instructions` before and after accepting it. */
  retrieve(id: string, options?: RequestOptions): APIPromise<AgentSuggestion> {
    return this.call("getAgentSuggestion", { path: { id }, options });
  }

  /**
   * Accepts an open suggestion: `guidance` adds its text to the agent's instructions, `eval_case` adds its question
   * to the eval set `eval_id` (else to the agent's set "From suggestions"), `knowledge_gap` changes nothing.
   */
  accept(id: string, params?: AgentSuggestionAcceptParams, options?: RequestOptions): APIPromise<AgentSuggestion> {
    return this.call("acceptAgentSuggestion", { path: { id }, body: params ?? {}, options });
  }

  /** Dismisses an open suggestion; nothing else changes. */
  dismiss(id: string, options?: RequestOptions): APIPromise<AgentSuggestion> {
    return this.call("dismissAgentSuggestion", { path: { id }, options });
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
