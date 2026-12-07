// Opus's own channels: the web chat widget and email (CH1).
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Account,
  CreateEmailDomainParams,
  CreateEmailInboxParams,
  CreateWidgetParams,
  EmailDomain,
  EmailDomainListParams,
  UpdateWidgetParams,
  Widget,
  WidgetListParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/** Web chat widgets: each is an account of channel `webchat` whose visitors land in the inbox. */
export class Widgets extends APIResource {
  /** Creates a widget for the sites in `allowed_origins`; embed it with its `id`. */
  create(params: CreateWidgetParams, options?: RequestOptions): APIPromise<Widget> {
    return this.call("createWidget", { body: params, options });
  }

  /** Pages the widgets, newest first. */
  list(params?: WidgetListParams, options?: RequestOptions): PagePromise<Widget> {
    return this.page("listWidgets", { query: params, options });
  }

  /** One widget (`wgt_...`). */
  retrieve(id: string, options?: RequestOptions): APIPromise<Widget> {
    return this.call("getWidget", { path: { id }, options });
  }

  /** Changes a widget's name, greeting, color or allowed origins. */
  update(id: string, params: UpdateWidgetParams, options?: RequestOptions): APIPromise<Widget> {
    return this.call("updateWidget", { path: { id }, body: params, options });
  }

  /** Removes a widget; its conversations stay in the inbox. */
  delete(id: string, options?: RequestOptions): APIPromise<Widget> {
    return this.call("deleteWidget", { path: { id }, options });
  }
}

/** The email channel: inboxes on in.opus.mn and the organization's verified sending domains. */
export class Email extends APIResource {
  /** Creates an email inbox (an account of channel `email`). */
  createInbox(params: CreateEmailInboxParams, options?: RequestOptions): APIPromise<Account> {
    return this.call("createEmailInbox", { body: params, options });
  }

  /** Adds a sending domain; publish its `records` in DNS, then verify it. */
  createDomain(params: CreateEmailDomainParams, options?: RequestOptions): APIPromise<EmailDomain> {
    return this.call("createEmailDomain", { body: params, options });
  }

  /** Pages the sending domains, newest first. */
  listDomains(params?: EmailDomainListParams, options?: RequestOptions): PagePromise<EmailDomain> {
    return this.page("listEmailDomains", { query: params, options });
  }

  /** One sending domain (`edom_...`) with its DNS records and status. */
  retrieveDomain(id: string, options?: RequestOptions): APIPromise<EmailDomain> {
    return this.call("getEmailDomain", { path: { id }, options });
  }

  /** Asks for the domain's DNS records to be checked again. */
  verifyDomain(id: string, options?: RequestOptions): APIPromise<EmailDomain> {
    return this.call("verifyEmailDomain", { path: { id }, options });
  }

  /** Removes a sending domain; inboxes on it send from their in.opus.mn address again. */
  deleteDomain(id: string, options?: RequestOptions): APIPromise<EmailDomain> {
    return this.call("deleteEmailDomain", { path: { id }, options });
  }
}
