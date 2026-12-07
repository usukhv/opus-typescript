// Connected accounts (Pages, Instagram, Threads, WhatsApp, Telegram and Discord bots, Slack apps) and the hosted
// connect flow.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  Account,
  AccountLink,
  AccountLinkParams,
  AccountListParams,
  AccountUpdateParams,
  AutomationSettings,
  AutomationSettingsUpdateParams,
  ConnectSession,
  ConnectSessionCreateParams,
  CreatedConnectSession,
  DiscordBotConnectParams,
  MessagingProfile,
  MessagingProfileUpdateParams,
  SlackAppConnectParams,
  LineChannelConnectParams,
  TeamsBotConnectParams,
  TelegramBotConnectParams,
  ViberBotConnectParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class Accounts extends APIResource {
  /** Pages the connected accounts; filter with `workspace_id`, `provider`, `account_type` and `status`. */
  list(params?: AccountListParams, options?: RequestOptions): PagePromise<Account> {
    return this.page("listAccounts", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Account> {
    return this.call("getAccount", { path: { id }, options });
  }

  /**
   * The m.me, ig.me, wa.me or t.me link that opens a conversation with the account, carrying `ref`; the ref
   * comes back as the `entry_point` of the person's message. For the QR code (SVG), request
   * `GET /v1/accounts/{id}/link?format=svg` yourself.
   */
  link(id: string, params?: AccountLinkParams, options?: RequestOptions): APIPromise<AccountLink> {
    return this.call("getAccountLink", { path: { id }, query: params, options });
  }

  update(id: string, params: AccountUpdateParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("updateAccount", { path: { id }, body: params, options });
  }

  /** Disconnects the account; answers with the account in its final state. */
  disconnect(id: string, options?: RequestOptions): APIPromise<Account> {
    return this.call("disconnectAccount", { path: { id }, options });
  }

  /**
   * Connects a Telegram bot by its BotFather token. The API does not take an Idempotency-Key here (the request
   * holds a secret), so the SDK retries only a 429.
   */
  connectTelegram(params: TelegramBotConnectParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("connectTelegramBot", { body: params, options });
  }

  /**
   * Connects a Discord bot by its token; its direct messages reach Opus over the Gateway. The API does not take an
   * Idempotency-Key here (the request holds a secret), so the SDK retries only a 429.
   */
  connectDiscord(params: DiscordBotConnectParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("connectDiscordBot", { body: params, options });
  }

  /**
   * Connects a Slack app by its bot token and signing secret (and rotation credentials). Set the app's Request URL
   * to the answer's `provider_data.events_url`. The API does not take an Idempotency-Key here (the request holds
   * secrets), so the SDK retries only a 429.
   */
  connectSlack(params: SlackAppConnectParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("connectSlackApp", { body: params, options });
  }

  /**
   * Connects a LINE Official Account by its Messaging API channel's id and secret. Like `connectTelegram`, the
   * request holds a secret, so it takes no Idempotency-Key and the SDK retries only a 429.
   */
  connectLine(params: LineChannelConnectParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("connectLineChannel", { body: params, options });
  }

  /**
   * Connects a Viber bot by its auth token. Like `connectTelegram`, the request holds a secret, so it takes no
   * Idempotency-Key and the SDK retries only a 429.
   */
  connectViber(params: ViberBotConnectParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("connectViberBot", { body: params, options });
  }

  /**
   * Connects a Microsoft Teams bot (the customer's own single-tenant Azure Bot) by its app id, a client secret and
   * its tenant. Like `connectTelegram`, the request holds a secret, so it takes no Idempotency-Key and the SDK
   * retries only a 429. Set the answer's `provider_data.messaging_endpoint` as the bot's messaging endpoint.
   */
  connectTeams(params: TeamsBotConnectParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("connectTeamsBot", { body: params, options });
  }

  /** The messaging profile Opus last set on the account, with its `status` (`not_set`, `queued`, `applied`, `failed`). */
  retrieveMessagingProfile(id: string, options?: RequestOptions): APIPromise<MessagingProfile> {
    return this.call("getMessagingProfile", { path: { id }, options });
  }

  /**
   * Replaces the account's messaging profile (a field left out is removed) and answers with it queued; the worker
   * applies it to the platform. A PUT is idempotent by itself, so the SDK sends no Idempotency-Key.
   */
  updateMessagingProfile(
    id: string,
    params: MessagingProfileUpdateParams,
    options?: RequestOptions,
  ): APIPromise<MessagingProfile> {
    return this.call("putMessagingProfile", { path: { id }, body: params, options });
  }

  /** The account's bot disclosure and automated private reply budget; the defaults until they are set. */
  retrieveAutomationSettings(id: string, options?: RequestOptions): APIPromise<AutomationSettings> {
    return this.call("getAutomationSettings", { path: { id }, options });
  }

  /** Replaces the account's automation settings; what the params leave out goes back to its default. */
  updateAutomationSettings(
    id: string,
    params: AutomationSettingsUpdateParams,
    options?: RequestOptions,
  ): APIPromise<AutomationSettings> {
    return this.call("putAutomationSettings", { path: { id }, body: params, options });
  }
}

export class ConnectSessions extends APIResource {
  /**
   * Starts a hosted connect flow for one of your customers; send them to the returned URL. The API does not
   * take an Idempotency-Key here, so the SDK retries only a 429.
   */
  create(params: ConnectSessionCreateParams, options?: RequestOptions): APIPromise<CreatedConnectSession> {
    return this.call("createConnectSession", { body: params, options });
  }

  /** The session with its status and what it connected. */
  retrieve(id: string, options?: RequestOptions): APIPromise<ConnectSession> {
    return this.call("getConnectSession", { path: { id }, options });
  }
}

export class Connect {
  readonly sessions: ConnectSessions;

  constructor(transport: Transport) {
    this.sessions = new ConnectSessions(transport);
  }
}
