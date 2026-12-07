// Meta platform resources of a connected account: leads, ads, insights, Threads, WhatsApp and conversions.
// Their lists page with the platform's own cursor; the SDK treats it like any other `next_cursor`.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  Account,
  AccountInsightParams,
  ConversionEvent,
  ConversionEventSendParams,
  Lead,
  LeadForm,
  LeadFormCreateParams,
  LeadFormLeadListParams,
  LeadFormListParams,
  LeadFormSettings,
  LeadFormSettingsPutParams,
  LeadListParams,
  MetricList,
  PlatformLead,
  PlatformPost,
  PlatformPostInsightParams,
  PlatformPostListParams,
  PostInsightParams,
  ThreadsMentionListParams,
  ThreadsReply,
  ThreadsReplyCreateParams,
  ThreadsReplyJob,
  ThreadsReplyListParams,
  ThreadsReplyVisibility,
  WhatsAppConversationStart,
  WhatsAppConversationStartParams,
  WhatsAppPhone,
  WhatsAppTemplate,
  WhatsAppTemplateCreateParams,
  WhatsAppTemplateListParams,
} from "../types.js";
import { MetaAds } from "./meta-ads.js";
import { APIResource } from "./resource.js";

export class MetaLeadForms extends APIResource {
  /** Pages the lead forms of a Page, as the platform lists them. */
  list(accountId: string, params?: LeadFormListParams, options?: RequestOptions): PagePromise<LeadForm> {
    return this.page("listLeadForms", { path: { id: accountId }, query: params, options });
  }

  create(accountId: string, params: LeadFormCreateParams, options?: RequestOptions): APIPromise<LeadForm> {
    return this.call("createLeadForm", { path: { id: accountId }, body: params, options });
  }

  /** Archives a lead form of the Page: it stops taking leads, its leads stay. */
  archive(accountId: string, formId: string, options?: RequestOptions): APIPromise<LeadForm> {
    return this.call("archiveLeadForm", { path: { id: accountId, form_id: formId }, options });
  }

  /** What Opus does with the form's leads: the contact fields answers go to and the answers' scores. */
  getSettings(accountId: string, formId: string, options?: RequestOptions): APIPromise<LeadFormSettings> {
    return this.call("getLeadFormSettings", { path: { id: accountId, form_id: formId }, options });
  }

  /** Replaces the form's settings (`field_map`, `scores`); they apply to leads received afterwards. */
  putSettings(
    accountId: string,
    formId: string,
    params: LeadFormSettingsPutParams,
    options?: RequestOptions,
  ): APIPromise<LeadFormSettings> {
    return this.call("putLeadFormSettings", { path: { id: accountId, form_id: formId }, body: params, options });
  }

  /** Pages the leads of one form straight from the platform. */
  listLeads(
    accountId: string,
    formId: string,
    params?: LeadFormLeadListParams,
    options?: RequestOptions,
  ): PagePromise<PlatformLead> {
    return this.page("listLeadFormLeads", { path: { id: accountId, form_id: formId }, query: params, options });
  }
}

export class MetaLeads extends APIResource {
  readonly forms: MetaLeadForms;

  constructor(transport: Transport) {
    super(transport);
    this.forms = new MetaLeadForms(transport);
  }

  /** Pages the leads Opus received; filter with `workspace_id`, `account_id` and the form. */
  list(params?: LeadListParams, options?: RequestOptions): PagePromise<Lead> {
    return this.page("listLeads", { query: params, options });
  }
}

export class MetaInsights extends APIResource {
  /** Metrics of a connected account. Always one page. */
  account(accountId: string, params?: AccountInsightParams, options?: RequestOptions): APIPromise<MetricList> {
    return this.call("getAccountInsights", { path: { id: accountId }, query: params, options });
  }

  /** Metrics of a post published through Opus (`post_...`). Always one page. */
  post(postId: string, params?: PostInsightParams, options?: RequestOptions): APIPromise<MetricList> {
    return this.call("getPostInsights", { path: { id: postId }, query: params, options });
  }

  /** Metrics of any post of the account, by the platform's id of the post. Always one page. */
  platformPost(
    accountId: string,
    platformPostId: string,
    params?: PlatformPostInsightParams,
    options?: RequestOptions,
  ): APIPromise<MetricList> {
    const path = { id: accountId, post_id: platformPostId };
    return this.call("getPlatformPostInsights", { path, query: params, options });
  }

  /** Pages the account's posts as the platform lists them, including those not published through Opus. */
  listPlatformPosts(
    accountId: string,
    params?: PlatformPostListParams,
    options?: RequestOptions,
  ): PagePromise<PlatformPost> {
    return this.page("listPlatformPosts", { path: { id: accountId }, query: params, options });
  }
}

export class MetaThreads extends APIResource {
  /** Pages the replies under a Threads post or reply. */
  listReplies(
    accountId: string,
    mediaId: string,
    params?: ThreadsReplyListParams,
    options?: RequestOptions,
  ): PagePromise<ThreadsReply> {
    return this.page("listThreadsReplies", { path: { id: accountId, media_id: mediaId }, query: params, options });
  }

  /** Pages the posts that mention the connected profile. */
  listMentions(
    accountId: string,
    params?: ThreadsMentionListParams,
    options?: RequestOptions,
  ): PagePromise<ThreadsReply> {
    return this.page("listThreadsMentions", { path: { id: accountId }, query: params, options });
  }

  /**
   * Replies under a Threads post or reply. Resolves with the `threads_reply_job` the API answered (`202`,
   * `status: queued`): the reply is published in the background. Read it again with `retrieveReplyJob`; it ends
   * `published` or `failed`.
   */
  createReply(
    accountId: string,
    mediaId: string,
    params: ThreadsReplyCreateParams,
    options?: RequestOptions,
  ): APIPromise<ThreadsReplyJob> {
    return this.call("createThreadsReply", { path: { id: accountId, media_id: mediaId }, body: params, options });
  }

  /** One reply job (`trj_...`): `queued`, then `published` with its `provider_id`, or `failed`. */
  retrieveReplyJob(accountId: string, jobId: string, options?: RequestOptions): APIPromise<ThreadsReplyJob> {
    return this.call("getThreadsReplyJob", { path: { id: accountId, job_id: jobId }, options });
  }

  hideReply(accountId: string, replyId: string, options?: RequestOptions): APIPromise<ThreadsReplyVisibility> {
    return this.call("hideThreadsReply", { path: { id: accountId, reply_id: replyId }, options });
  }

  unhideReply(accountId: string, replyId: string, options?: RequestOptions): APIPromise<ThreadsReplyVisibility> {
    return this.call("unhideThreadsReply", { path: { id: accountId, reply_id: replyId }, options });
  }
}

export class MetaWhatsAppTemplates extends APIResource {
  list(
    accountId: string,
    params?: WhatsAppTemplateListParams,
    options?: RequestOptions,
  ): PagePromise<WhatsAppTemplate> {
    return this.page("listWhatsAppTemplates", { path: { id: accountId }, query: params, options });
  }

  /** Submits a template for the platform's review. */
  create(
    accountId: string,
    params: WhatsAppTemplateCreateParams,
    options?: RequestOptions,
  ): APIPromise<WhatsAppTemplate> {
    return this.call("createWhatsAppTemplate", { path: { id: accountId }, body: params, options });
  }
}

export class MetaWhatsApp extends APIResource {
  readonly templates: MetaWhatsAppTemplates;

  constructor(transport: Transport) {
    super(transport);
    this.templates = new MetaWhatsAppTemplates(transport);
  }

  /** The phone number of the WhatsApp account with its quality and limits. */
  retrievePhone(accountId: string, options?: RequestOptions): APIPromise<WhatsAppPhone> {
    return this.call("getWhatsAppPhone", { path: { id: accountId }, options });
  }

  /** Opens a conversation with a template message; resolves with the conversation and the message. */
  startConversation(
    accountId: string,
    params: WhatsAppConversationStartParams,
    options?: RequestOptions,
  ): APIPromise<WhatsAppConversationStart> {
    return this.call("startWhatsAppConversation", { path: { id: accountId }, body: params, options });
  }
}

export class MetaConversions extends APIResource {
  /** Reports a conversion event (Conversions API) for the person of a conversation. */
  send(
    conversationId: string,
    params: ConversionEventSendParams,
    options?: RequestOptions,
  ): APIPromise<ConversionEvent> {
    return this.call("sendConversionEvent", { path: { id: conversationId }, body: params, options });
  }

  /** Links a WhatsApp account's dataset: the one Meta keeps for its WhatsApp Business Account; resolves with the account. */
  linkDataset(accountId: string, options?: RequestOptions): APIPromise<Account> {
    return this.call("linkConversionsDataset", { path: { id: accountId }, options });
  }
}

/** `opus.meta`: the resources that exist only on Meta platforms. */
export class Meta {
  readonly leads: MetaLeads;
  readonly ads: MetaAds;
  readonly insights: MetaInsights;
  readonly threads: MetaThreads;
  readonly whatsapp: MetaWhatsApp;
  readonly conversions: MetaConversions;

  constructor(transport: Transport) {
    this.leads = new MetaLeads(transport);
    this.ads = new MetaAds(transport);
    this.insights = new MetaInsights(transport);
    this.threads = new MetaThreads(transport);
    this.whatsapp = new MetaWhatsApp(transport);
    this.conversions = new MetaConversions(transport);
  }
}
