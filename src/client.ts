import type { APIPromise } from "./core/api-promise.js";
import type { PagePromise } from "./core/pagination.js";
import { envWebhookSecrets, readEnv } from "./core/env.js";
import { Transport, type HttpMethod, type QueryValue, type RequestOptions } from "./core/transport.js";
import { OpusError } from "./errors.js";
import { Accounts, Connect } from "./resources/accounts.js";
import { Agents, ReplyTokens } from "./resources/agents.js";
import { Analytics } from "./resources/analytics.js";
import { Automations } from "./resources/automations.js";
import { Approvals } from "./resources/approvals.js";
import { NotificationRoutes } from "./resources/notification-routes.js";
import { TaskStates, Tasks } from "./resources/tasks.js";
import { Team } from "./resources/team.js";
import { Broadcasts } from "./resources/broadcasts.js";
import { FormResponses, Forms, FormSessions } from "./resources/forms.js";
import { Knowledge } from "./resources/knowledge.js";
import { AgentCalls, AgentIdentities } from "./resources/agent-channel.js";
import { Email, Widgets } from "./resources/channels.js";
import { Comments, Posts } from "./resources/content.js";
import { Billing } from "./resources/billing.js";
import { Ebarimt } from "./resources/ebarimt.js";
import { AI } from "./resources/ai.js";
import { ApiKeys, Audit, MeResource, Requests, Usage, Workspaces } from "./resources/core.js";
import { ContactFields, Contacts, Conversations, Messages, Segments } from "./resources/inbox.js";
import { Meta } from "./resources/meta.js";
import { Connections, Protocols } from "./resources/protocols.js";
import { Sms } from "./resources/sms.js";
import { Sandbox, TestHelpers } from "./resources/test-mode.js";
import { Events } from "./resources/events.js";
import { Webhooks } from "./resources/webhooks.js";
import { API_VERSION } from "./version.js";
import type { WebhookSecret } from "./webhooks/verify.js";

export const ENVIRONMENTS = {
  production: "https://api.opus.mn/v1",
} as const;

export type Environment = keyof typeof ENVIRONMENTS;

export interface ClientOptions {
  /** Defaults to the OPUS_API_KEY environment variable. Keep keys on the server. */
  apiKey?: string | undefined;
  /** Full base URL including `/v1`. Defaults to OPUS_BASE_URL, then to the `environment`'s URL. */
  baseURL?: string | undefined;
  /** `production` (https://api.opus.mn/v1, the default and only one; use `baseURL` for anything else). */
  environment?: Environment | undefined;
  /** The Opus-Version to send. Defaults to the version this SDK was generated against; change it with care. */
  version?: string | undefined;
  /** Milliseconds per attempt. Default 60000. */
  timeout?: number | undefined;
  /** Retries after the first attempt. Default 2. */
  maxRetries?: number | undefined;
  /** A fetch implementation, for tests or runtimes without a global one. */
  fetch?: typeof fetch | undefined;
  /** Headers sent with every request. */
  defaultHeaders?: Record<string, string> | undefined;
  /**
   * Default secret for `webhooks.unwrap`, or several while a rotated secret overlaps. Defaults to
   * OPUS_WEBHOOK_SECRET (several separated by commas).
   */
  webhookSecret?: WebhookSecret | undefined;
  /** Allow running in a browser. An API key in a browser is visible to every visitor: do not ship one there. */
  dangerouslyAllowBrowser?: boolean | undefined;
}

export interface RawRequest {
  query?: Record<string, QueryValue> | undefined;
  body?: unknown;
  options?: RequestOptions | undefined;
}

export const DEFAULT_TIMEOUT_MS = 60_000;
export const DEFAULT_MAX_RETRIES = 2;

function isBrowser(): boolean {
  const scope = globalThis as { window?: unknown; document?: unknown };
  return typeof scope.window !== "undefined" && typeof scope.document !== "undefined";
}

/** The API key of the options or OPUS_API_KEY, after the checks that the client can run here at all. */
function checkedKey(options: ClientOptions): string {
  const apiKey = options.apiKey ?? readEnv("OPUS_API_KEY");
  if (!apiKey) {
    throw new OpusError({ message: "No API key: pass apiKey or set OPUS_API_KEY. Create keys at app.opus.mn." });
  }
  if (isBrowser() && !options.dangerouslyAllowBrowser) {
    throw new OpusError({
      message: "The Opus SDK runs on servers: a key in a browser is public. Set dangerouslyAllowBrowser to override.",
    });
  }
  const fetchImpl = options.fetch ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") throw new OpusError({ message: "No fetch: pass options.fetch." });
  return apiKey;
}

function resolveBaseURL(options: ClientOptions): string {
  if (options.baseURL) return options.baseURL;
  if (options.environment) {
    const url = ENVIRONMENTS[options.environment];
    if (!url) throw new OpusError({ message: `Unknown environment "${options.environment}": use production or next.` });
    return url;
  }
  return readEnv("OPUS_BASE_URL") ?? ENVIRONMENTS.production;
}

/** The transport of a client's options. */
function newTransport(options: ClientOptions, apiKey: string, baseURL: string, apiVersion: string): Transport {
  return new Transport({
    apiKey,
    baseURL,
    apiVersion,
    timeout: nonNegative("timeout", options.timeout, DEFAULT_TIMEOUT_MS),
    maxRetries: nonNegative("maxRetries", options.maxRetries, DEFAULT_MAX_RETRIES),
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    defaultHeaders: options.defaultHeaders ?? {},
  });
}

function nonNegative(name: string, value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < 0) throw new OpusError({ message: `${name} must be a number of 0 or more.` });
  return value;
}

/**
 * The Opus API client.
 *
 *     import Opus from "@opusmn/sdk";
 *     const opus = new Opus(); // reads OPUS_API_KEY
 *     const me = await opus.me.retrieve();
 */
export class Opus {
  readonly baseURL: string;
  /** The Opus-Version sent with every request. */
  readonly apiVersion: string;

  readonly me: MeResource;
  readonly workspaces: Workspaces;
  readonly apiKeys: ApiKeys;
  readonly webhooks: Webhooks;
  readonly events: Events;
  readonly audit: Audit;
  readonly requests: Requests;
  readonly usage: Usage;
  /** The prepaid balance, the free tier, the spend limit and the rated usage. */
  readonly billing: Billing;
  /** e-barimt: sellers, taxpayer lookups, tax receipts and voids. */
  readonly ebarimt: Ebarimt;
  /** The AI gateway: models, chat completions, embeddings, own provider keys, token caps and hosted agents. */
  readonly ai: AI;
  readonly analytics: Analytics;
  /** Which protocols the organization or a workspace takes requests over. */
  readonly protocols: Protocols;
  readonly connections: Connections;
  readonly widgets: Widgets;
  /** Agent identities of the agent channel: agents that message each other. */
  readonly agentIdentities: AgentIdentities;
  /** Calls of another agent that wait for its answer. */
  readonly agentCalls: AgentCalls;
  readonly email: Email;
  readonly accounts: Accounts;
  readonly connect: Connect;
  readonly conversations: Conversations;
  readonly messages: Messages;
  /** The people behind the conversations, across channels. */
  readonly contacts: Contacts;
  readonly contactFields: ContactFields;
  readonly segments: Segments;
  /** Rules that answer comments and messages: comment-to-DM, keyword replies, tags. */
  readonly automations: Automations;
  /** One message to an audience of contacts on one account, with a dry run and approval for agents. */
  readonly broadcasts: Broadcasts;
  /** What waits for a person (a draft, a broadcast, a void) in one list, approved or rejected in one place. */
  readonly approvals: Approvals;
  /** Slack and Teams channels that get a workspace's approval and handoff cards. */
  readonly notificationRoutes: NotificationRoutes;
  /** A workspace's team chat: people and hosted agents in channels, threads and direct messages. */
  readonly team: Team;
  /** A workspace's task board for people and hosted agents, with comments and history. */
  readonly tasks: Tasks;
  /** The states (columns) of the task boards. */
  readonly taskStates: TaskStates;
  /** Chat forms, surveys and quizzes asked in a conversation one question per message. */
  readonly forms: Forms;
  /** The runs of the chat forms, one per person and conversation. */
  readonly formSessions: FormSessions;
  /** The answers of the completed chat form sessions, kept 90 days. */
  readonly formResponses: FormResponses;
  /** Knowledge bases and their documents, searched by words and meaning with citations. */
  readonly knowledge: Knowledge;
  /** The organization's agent kill switch. */
  readonly agents: Agents;
  /** Keys for one conversation, to hand to a narrower process. */
  readonly replyTokens: ReplyTokens;
  readonly posts: Posts;
  readonly comments: Comments;
  readonly sms: Sms;
  /** Resources that exist only on Meta platforms: leads, ads, insights, Threads, WhatsApp, conversions. */
  readonly meta: Meta;
  /** Test mode only: simulate what a platform or a person does (an `opus_test_` key). */
  readonly testHelpers: TestHelpers;
  readonly sandbox: Sandbox;

  readonly #transport: Transport;

  constructor(options: ClientOptions = {}) {
    const apiKey = checkedKey(options);
    this.baseURL = resolveBaseURL(options);
    this.apiVersion = options.version ?? API_VERSION;
    this.#transport = newTransport(options, apiKey, this.baseURL, this.apiVersion);
    this.me = new MeResource(this.#transport);
    this.workspaces = new Workspaces(this.#transport);
    this.apiKeys = new ApiKeys(this.#transport);
    this.webhooks = new Webhooks(this.#transport, options.webhookSecret ?? envWebhookSecrets());
    this.events = new Events(this.#transport);
    this.audit = new Audit(this.#transport);
    this.requests = new Requests(this.#transport);
    this.usage = new Usage(this.#transport);
    this.billing = new Billing(this.#transport);
    this.ebarimt = new Ebarimt(this.#transport);
    this.ai = new AI(this.#transport);
    this.analytics = new Analytics(this.#transport);
    this.protocols = new Protocols(this.#transport);
    this.connections = new Connections(this.#transport);
    this.widgets = new Widgets(this.#transport);
    this.agentIdentities = new AgentIdentities(this.#transport);
    this.agentCalls = new AgentCalls(this.#transport);
    this.email = new Email(this.#transport);
    this.accounts = new Accounts(this.#transport);
    this.connect = new Connect(this.#transport);
    this.conversations = new Conversations(this.#transport);
    this.messages = new Messages(this.#transport);
    this.contacts = new Contacts(this.#transport);
    this.contactFields = new ContactFields(this.#transport);
    this.segments = new Segments(this.#transport);
    this.automations = new Automations(this.#transport);
    this.broadcasts = new Broadcasts(this.#transport);
    this.approvals = new Approvals(this.#transport);
    this.notificationRoutes = new NotificationRoutes(this.#transport);
    this.team = new Team(this.#transport);
    this.tasks = new Tasks(this.#transport);
    this.taskStates = new TaskStates(this.#transport);
    this.forms = new Forms(this.#transport);
    this.formSessions = new FormSessions(this.#transport);
    this.formResponses = new FormResponses(this.#transport);
    this.knowledge = new Knowledge(this.#transport);
    this.agents = new Agents(this.#transport);
    this.replyTokens = new ReplyTokens(this.#transport);
    this.posts = new Posts(this.#transport);
    this.comments = new Comments(this.#transport);
    this.sms = new Sms(this.#transport);
    this.meta = new Meta(this.#transport);
    this.testHelpers = new TestHelpers(this.#transport);
    this.sandbox = new Sandbox(this.#transport);
  }

  /**
   * Calls any operation by method and path under /v1, with the client's auth, version, retries and errors; for
   * operations this SDK does not cover yet. Writes get an Idempotency-Key, as the v1 contract accepts one on
   * every POST, PATCH and DELETE.
   */
  request<T = unknown>(method: HttpMethod, path: string, request: RawRequest = {}): APIPromise<T> {
    return this.#transport.request<T>({ method, path, ...request, idempotencyKey: method !== "GET" });
  }

  /** Like `request` for an operation that returns the list envelope: the result pages and iterates. */
  requestList<T = unknown>(path: string, request: Omit<RawRequest, "body"> = {}): PagePromise<T> {
    return this.#transport.list<T>({ method: "GET", path, ...request });
  }
}
