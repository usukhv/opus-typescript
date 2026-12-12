// The inbox: conversations and their messages. Sending is asynchronous: 202 with the message `queued`.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import { DEFAULT_WAIT_TIMEOUT_MS, pollUntil, type WaitOptions } from "../core/poll.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  Contact,
  ContactAddTagsParams,
  ContactBulkTag,
  ContactBulkTagParams,
  ContactField,
  ContactFieldCreateParams,
  ContactFieldListParams,
  ContactFieldUpdateParams,
  ContactImport,
  ContactImportCreateParams,
  ContactListParams,
  ContactNote,
  ContactNoteCreateParams,
  ContactNoteListParams,
  ContactSubscriptionList,
  ContactSubscriptionsSetParams,
  ContactUpdateParams,
  Conversation,
  ConversationContext,
  ConversationContextParams,
  ConversationHandoffResult,
  ConversationListParams,
  ConversationOutcome,
  ConversationOutcomeResult,
  ConversationUpdateParams,
  DeletedContact,
  HandoffParams,
  Message,
  MessageApproveParams,
  MessageCreateParams,
  MessageListParams,
  MessageRejectParams,
  MessageSendParams,
  ResolveConversationParams,
  ResumeConversationParams,
  Segment,
  SegmentContactListParams,
  SegmentCreateParams,
  SegmentListParams,
  SegmentUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/** The largest `wait` the API accepts, in seconds. */
const MAX_SERVER_WAIT_SECONDS = 30;

/** Statuses after which the send itself is over. An unknown (newer) status keeps the wait going. */
const FINAL_MESSAGE_STATUSES: ReadonlySet<string> = new Set(["sent", "delivered", "read", "failed", "received"]);

export class Conversations extends APIResource {
  /** Pages the conversations; filter with `workspace_id` and `account_id`, order with `sort`. */
  list(params?: ConversationListParams, options?: RequestOptions): PagePromise<Conversation> {
    return this.page("listConversations", { query: params, options });
  }

  /** One conversation; `window.open` says whether a free-form message may be sent now. */
  retrieve(id: string, options?: RequestOptions): APIPromise<Conversation> {
    return this.call("getConversation", { path: { id }, options });
  }

  /** Merges `metadata` into the conversation's; a key with an empty value is removed. */
  update(id: string, params: ConversationUpdateParams, options?: RequestOptions): APIPromise<Conversation> {
    return this.call("updateConversation", { path: { id }, body: params, options });
  }

  markRead(id: string, options?: RequestOptions): APIPromise<Conversation> {
    return this.call("markConversationRead", { path: { id }, options });
  }

  /**
   * What an agent needs before it replies: the conversation, its contact, `capabilities` (what may be sent now,
   * and why not), the handoff state and the last `messages` (oldest first; `untrusted` marks what the person wrote).
   */
  context(id: string, params?: ConversationContextParams, options?: RequestOptions): APIPromise<ConversationContext> {
    return this.call("getConversationContext", { path: { id }, query: params, options });
  }

  /**
   * Hands the conversation to a person: agent keys may not send to it until `paused_until` (24 hours by default)
   * or a resume; they may still suggest drafts. Any key that may send may ask for it.
   */
  handoff(id: string, params: HandoffParams, options?: RequestOptions): APIPromise<ConversationHandoffResult> {
    return this.call("handoffConversation", { path: { id }, body: params, options });
  }

  /** Gives the conversation back to the agents (optionally to one agent key). Agent keys may not call it. */
  resume(
    id: string,
    params?: ResumeConversationParams,
    options?: RequestOptions,
  ): APIPromise<ConversationHandoffResult> {
    return this.call("resumeConversation", { path: { id }, body: params, options });
  }

  /**
   * The conversation's outcome: `open`, `resolved`, `handed_off` or `abandoned`, who set it (`agent`, `human`,
   * `rule`), how often it was reopened and, once resolved, the resolve's `note` and `resolution_cost`.
   */
  outcome(id: string, options?: RequestOptions): APIPromise<ConversationOutcome> {
    return this.call("getConversationOutcome", { path: { id }, options });
  }

  /**
   * Marks the conversation resolved (`outcome_by: agent` for agent keys, `human` for others) and emits
   * `conversation.resolved`. The person's next message reopens it.
   */
  resolve(
    id: string,
    params?: ResolveConversationParams,
    options?: RequestOptions,
  ): APIPromise<ConversationOutcomeResult> {
    return this.call("resolveConversation", { path: { id }, body: params, options });
  }

  /** Opens a resolved or abandoned conversation again, counted in `reopened_count`. */
  reopen(id: string, options?: RequestOptions): APIPromise<ConversationOutcomeResult> {
    return this.call("reopenConversation", { path: { id }, options });
  }
}

export class Contacts extends APIResource {
  /** CSV imports of contacts into a workspace. */
  readonly imports: ContactImports;

  constructor(transport: Transport) {
    super(transport);
    this.imports = new ContactImports(transport);
  }

  /**
   * Pages the contacts: the people behind the conversations and those imported, across channels. Filter by
   * `q`, `tag` (every one must match), `channel`, `phone` and `subscribed`; custom fields as `field.<key>`.
   */
  list(params?: ContactListParams & Record<`field.${string}`, string>, options?: RequestOptions): PagePromise<Contact> {
    return this.page("listContacts", { query: params, options });
  }

  /** One contact with its channel identities, tags and custom fields. */
  retrieve(id: string, options?: RequestOptions): APIPromise<Contact> {
    return this.call("getContact", { path: { id }, options });
  }

  /** Merges `metadata` (an empty value removes a key) and sets `fields` (null removes one). */
  update(id: string, params: ContactUpdateParams, options?: RequestOptions): APIPromise<Contact> {
    return this.call("updateContact", { path: { id }, body: params, options });
  }

  /** Adds tags; a tag the contact has changes nothing. */
  addTags(id: string, params: ContactAddTagsParams, options?: RequestOptions): APIPromise<Contact> {
    return this.call("addContactTags", { path: { id }, body: params, options });
  }

  /** Removes one tag; a tag the contact does not have changes nothing. */
  removeTag(id: string, tag: string, options?: RequestOptions): APIPromise<Contact> {
    return this.call("removeContactTag", { path: { id, tag }, options });
  }

  /** Adds and removes tags on the contacts a filter or segment matches, at most 500 of them. */
  bulkTag(params: ContactBulkTagParams, options?: RequestOptions): APIPromise<ContactBulkTag> {
    return this.call("bulkTagContacts", { body: params, options });
  }

  /** What is recorded about the contact's consent, per channel and topic. */
  listSubscriptions(id: string, options?: RequestOptions): APIPromise<ContactSubscriptionList> {
    return this.call("listContactSubscriptions", { path: { id }, options });
  }

  /** Records opt-ins and opt-outs; an SMS opt-out is the organization's SMS opt-out list. */
  setSubscriptions(
    id: string,
    params: ContactSubscriptionsSetParams,
    options?: RequestOptions,
  ): APIPromise<ContactSubscriptionList> {
    return this.call("setContactSubscriptions", { path: { id }, body: params, options });
  }

  /**
   * Deletes the contact and everything Opus keeps of theirs, at once and for good: identities, conversations and
   * messages, notes, tags, fields, subscriptions, leads, form answers and the runs about them. Needs a person's key.
   */
  delete(id: string, options?: RequestOptions): APIPromise<DeletedContact> {
    return this.call("deleteContact", { path: { id }, options });
  }

  /** Pages the notes about the contact that have not expired, newest first. */
  listNotes(id: string, params?: ContactNoteListParams, options?: RequestOptions): PagePromise<ContactNote> {
    return this.page("listContactNotes", { path: { id }, query: params, options });
  }

  /**
   * Writes a note about the contact (1 to 2000 characters); a person's note is `trusted` unless sent `false`, a hosted
   * agent's never is. `source_message_id` ties it to the message it came from.
   */
  createNote(id: string, params: ContactNoteCreateParams, options?: RequestOptions): APIPromise<ContactNote> {
    return this.call("createContactNote", { path: { id }, body: params, options });
  }

  /** Deletes one note; answers with it as `status: deleted`. */
  deleteNote(id: string, noteId: string, options?: RequestOptions): APIPromise<ContactNote> {
    return this.call("deleteContactNote", { path: { id, note_id: noteId }, options });
  }
}

export class ContactImports extends APIResource {
  /** Queues a CSV of contacts; the import is `queued` and finishes in the background. */
  create(params: ContactImportCreateParams, options?: RequestOptions): APIPromise<ContactImport> {
    return this.call("createContactImport", { body: params, options });
  }

  /** The import with its status and report. */
  retrieve(id: string, options?: RequestOptions): APIPromise<ContactImport> {
    return this.call("getContactImport", { path: { id }, options });
  }
}

/** The schema of the contacts' custom fields. */
export class ContactFields extends APIResource {
  create(params: ContactFieldCreateParams, options?: RequestOptions): APIPromise<ContactField> {
    return this.call("createContactField", { body: params, options });
  }

  list(params?: ContactFieldListParams, options?: RequestOptions): PagePromise<ContactField> {
    return this.page("listContactFields", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<ContactField> {
    return this.call("getContactField", { path: { id }, options });
  }

  /** Changes the label or adds options to an enum field. */
  update(id: string, params: ContactFieldUpdateParams, options?: RequestOptions): APIPromise<ContactField> {
    return this.call("updateContactField", { path: { id }, body: params, options });
  }

  /** Deletes the field and its values; answers with it as `status: deleted`. */
  delete(id: string, options?: RequestOptions): APIPromise<ContactField> {
    return this.call("deleteContactField", { path: { id }, options });
  }
}

/** Saved filters of contacts, evaluated when read. */
export class Segments extends APIResource {
  create(params: SegmentCreateParams, options?: RequestOptions): APIPromise<Segment> {
    return this.call("createSegment", { body: params, options });
  }

  list(params?: SegmentListParams, options?: RequestOptions): PagePromise<Segment> {
    return this.page("listSegments", { query: params, options });
  }

  /** The segment with `count`, exact up to 100,000. */
  retrieve(id: string, options?: RequestOptions): APIPromise<Segment> {
    return this.call("getSegment", { path: { id }, options });
  }

  update(id: string, params: SegmentUpdateParams, options?: RequestOptions): APIPromise<Segment> {
    return this.call("updateSegment", { path: { id }, body: params, options });
  }

  delete(id: string, options?: RequestOptions): APIPromise<Segment> {
    return this.call("deleteSegment", { path: { id }, options });
  }

  /** Pages the contacts the segment matches now. */
  listContacts(id: string, params?: SegmentContactListParams, options?: RequestOptions): PagePromise<Contact> {
    return this.page("listSegmentContacts", { path: { id }, query: params, options });
  }
}

export class Messages extends APIResource {
  /**
   * Queues a message on any channel: to a `conversation`, or to a person (`channel`, `account`, `to`; on SMS the
   * account may be left out). Channel options go in `channel_data` with its `channel`. Resolves with the message
   * as the API answered (`202`), normally `status: queued`; `wait` (seconds, up to 30) holds the request until the
   * final state or until the time runs out.
   */
  create(params: MessageCreateParams, options?: RequestOptions): APIPromise<Message> {
    const { wait, include, ...body } = params;
    const query = {
      ...(wait === undefined ? {} : { wait }),
      ...(include === undefined ? {} : { include }),
    };
    return this.call("createMessage", { query, body, options });
  }

  /**
   * Queues a message to the conversation: exactly one of `text`, `attachment` or `template`. Resolves with the
   * message as the API answered (`202`), normally `status: queued`; the final state arrives through the
   * `message.sent` and `message.failed` webhooks, `retrieve` or `waitFor`. With `wait` (seconds, up to 30) the
   * API holds the request until the final state or until the time runs out.
   */
  send(conversationId: string, params: MessageSendParams, options?: RequestOptions): APIPromise<Message> {
    const { wait, ...body } = params;
    const query = wait === undefined ? undefined : { wait };
    return this.call("sendMessage", { path: { id: conversationId }, query, body, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Message> {
    return this.call("getMessage", { path: { id }, options });
  }

  /**
   * Sends a draft (`status: draft`, from `mode: suggest` or a key in suggest mode): queued as any send, the window
   * rules checked again. `text` replaces a text draft's. Agent keys may not approve.
   */
  approve(id: string, params: MessageApproveParams = {}, options?: RequestOptions): APIPromise<Message> {
    const { wait, ...body } = params;
    const query = wait === undefined ? undefined : { wait };
    return this.call("approveMessage", { path: { id }, query, body, options });
  }

  /** Refuses a draft: it stays, `status: rejected`, and is never sent. Agent keys may not reject. */
  reject(id: string, params?: MessageRejectParams, options?: RequestOptions): APIPromise<Message> {
    return this.call("rejectMessage", { path: { id }, body: params, options });
  }

  /** Pages the messages of a conversation. */
  list(conversationId: string, params?: MessageListParams, options?: RequestOptions): PagePromise<Message> {
    return this.page("listMessages", { path: { id: conversationId }, query: params, options });
  }

  /**
   * Polls the message until it is `sent` (or further: `delivered`, `read`) or `failed`. A failed message is
   * returned, not thrown: check `status` and `last_error`. Rejects with `OpusWaitTimeoutError` when the time
   * runs out. `initial` is the message as already known, to skip the first request.
   */
  waitFor(id: string, wait: WaitOptions<Message> = {}, initial?: Message): Promise<Message> {
    return pollUntil(
      {
        load: (options) => this.retrieve(id, options),
        done: (message) => FINAL_MESSAGE_STATUSES.has(message.status),
        describe: (message) => `message ${id} (status ${message.status})`,
        initial,
      },
      wait,
    );
  }

  /**
   * `send`, then wait for the final state: first on the server (`wait`, by default as long as the API and the
   * timeouts allow), then by polling for the rest of `wait.timeout`. `options` apply to the send.
   */
  async sendAndWait(
    conversationId: string,
    params: MessageSendParams,
    wait: WaitOptions<Message> = {},
    options: RequestOptions = {},
  ): Promise<Message> {
    const started = Date.now();
    const timeout = wait.timeout ?? DEFAULT_WAIT_TIMEOUT_MS;
    // Keep the held request well inside one attempt's timeout, so it is not abandoned and retried.
    const attemptTimeout = options.timeout ?? this.transport.config.timeout;
    const longest = Math.min(MAX_SERVER_WAIT_SECONDS, timeout / 1000, attemptTimeout / 2000);
    const serverWait = Math.max(0, Math.floor(longest));
    const signal = options.signal ?? wait.signal;
    const message = await this.send(
      conversationId,
      { ...params, wait: params.wait ?? serverWait },
      signal ? { ...options, signal } : options,
    );
    const left = Math.max(0, timeout - (Date.now() - started));
    return this.waitFor(message.id, { ...wait, timeout: left }, message);
  }
}
