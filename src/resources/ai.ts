// The AI gateway: models, chat completions and embeddings on the Opus balance, a workspace's own provider keys and
// the token caps.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  AIModelList,
  AIProviderKey,
  AIProviderKeyCreateParams,
  AIProviderKeyListParams,
  AIProviderKeyUpdateParams,
  AITokenCap,
  AITokenCapListParams,
  AITokenCapSetParams,
  ChatCompletion,
  ChatCompletionCreateParams,
  EmbeddingCreateParams,
  Embeddings,
} from "../types.js";
import {
  AgentEvalRuns,
  AgentEvals,
  AgentRuns,
  AgentSchedules,
  AgentSuggestions,
  HostedAgents,
} from "./hosted-agents.js";
import { AgentMemories } from "./memories.js";
import { APIResource } from "./resource.js";

/**
 * The AI gateway: Claude, OpenAI, Gemini and open models behind one OpenAI-compatible API, billed on the balance.
 * These methods answer whole; to stream a chat completion, point the OpenAI SDK at `https://api.opus.mn/v1/ai`.
 */
export class AI extends APIResource {
  /** A workspace's own keys of model providers. */
  readonly providerKeys: AIProviderKeys;
  /** The token caps of the organization, its workspaces and its keys. */
  readonly tokenCaps: AITokenCaps;
  /** Hosted agents that Opus runs on messages, comments and leads (`/v1/ai/agents`). */
  readonly agents: HostedAgents;
  /** The runs of the hosted agents, with their steps. */
  readonly agentRuns: AgentRuns;
  /** The eval sets of the hosted agents and their runs. */
  readonly agentEvals: AgentEvals;
  /** The runs of the eval sets, with each question's result. */
  readonly agentEvalRuns: AgentEvalRuns;
  /** The schedules of the hosted agents (`/v1/ai/agent_schedules`). */
  readonly agentSchedules: AgentSchedules;
  /** The suggestions of the hosted agents' daily review, accepted or dismissed. */
  readonly agentSuggestions: AgentSuggestions;
  /** What the hosted agents and workspaces remember: proposals for review, then active and pinned memories. */
  readonly memories: AgentMemories;

  constructor(transport: Transport) {
    super(transport);
    this.providerKeys = new AIProviderKeys(transport);
    this.tokenCaps = new AITokenCaps(transport);
    this.agents = new HostedAgents(transport);
    this.agentRuns = new AgentRuns(transport);
    this.agentEvals = new AgentEvals(transport);
    this.agentEvalRuns = new AgentEvalRuns(transport);
    this.agentSchedules = new AgentSchedules(transport);
    this.agentSuggestions = new AgentSuggestions(transport);
    this.memories = new AgentMemories(transport);
  }

  /** Every model with whether this key can call it now (`available`). */
  listModels(options?: RequestOptions): APIPromise<AIModelList> {
    return this.call("listAIModels", { options });
  }

  /** Runs a chat model on the messages; the balance holds the most it could cost until it answers. */
  createChatCompletion(params: ChatCompletionCreateParams, options?: RequestOptions): APIPromise<ChatCompletion> {
    return this.call("createChatCompletion", { body: { ...params, stream: false }, options });
  }

  /** Returns a vector for each input text from an embedding model. */
  createEmbeddings(params: EmbeddingCreateParams, options?: RequestOptions): APIPromise<Embeddings> {
    return this.call("createEmbeddings", { body: params, options });
  }
}

/**
 * A workspace's own provider keys: its keys' calls to that provider's models run on the key and are billed by the
 * platform fee (`ai_byo_tokens`). A key is never returned, only its last four characters.
 */
export class AIProviderKeys extends APIResource {
  /** Connects a workspace's key of a provider (`anthropic`, `openai`, `google`, or `open` with `base_url`). */
  create(params: AIProviderKeyCreateParams, options?: RequestOptions): APIPromise<AIProviderKey> {
    return this.call("createAIProviderKey", { body: params, options });
  }

  /** Pages the keys, newest first; filter by `workspace_id`. */
  list(params?: AIProviderKeyListParams, options?: RequestOptions): PagePromise<AIProviderKey> {
    return this.page("listAIProviderKeys", { query: params, options });
  }

  /** One key (`aipk_...`). */
  retrieve(id: string, options?: RequestOptions): APIPromise<AIProviderKey> {
    return this.call("getAIProviderKey", { path: { id }, options });
  }

  /** Replaces the key, an open host's `base_url`, or the `status` (`active`, `disabled`). */
  update(id: string, params: AIProviderKeyUpdateParams, options?: RequestOptions): APIPromise<AIProviderKey> {
    return this.call("updateAIProviderKey", { path: { id }, body: params, options });
  }

  /** Deletes a key; the workspace's calls run on Opus's key again. */
  delete(id: string, options?: RequestOptions): APIPromise<AIProviderKey> {
    return this.call("deleteAIProviderKey", { path: { id }, options });
  }
}

/** Token caps per UTC day and month; a call past one answers `429 ai_cap_reached`. An organization key's. */
export class AITokenCaps extends APIResource {
  /** Pages the caps that are set, each with what its day and month used. */
  list(params?: AITokenCapListParams, options?: RequestOptions): PagePromise<AITokenCap> {
    return this.page("listAITokenCaps", { query: params, options });
  }

  /** The caps and usage of the organization (`org_...`), a workspace (`ws_...`) or a key (`key_...`). */
  retrieve(subject: string, options?: RequestOptions): APIPromise<AITokenCap> {
    return this.call("getAITokenCap", { path: { subject }, options });
  }

  /** Sets the daily and monthly caps of a subject; `null` is none, both `null` remove them. */
  set(subject: string, params: AITokenCapSetParams, options?: RequestOptions): APIPromise<AITokenCap> {
    return this.call("setAITokenCap", { path: { subject }, body: params, options });
  }
}
