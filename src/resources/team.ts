// Team chat: the people and hosted agents of a workspace talking in channels, threads and direct messages.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  DigestSubscription,
  DigestSubscriptionCreateParams,
  DigestSubscriptionListParams,
  DigestSubscriptionUpdateParams,
  TeamChannel,
  TeamChannelCreateParams,
  TeamChannelListParams,
  TeamChannelMember,
  TeamChannelMemberAddParams,
  TeamChannelMemberList,
  TeamChannelReadParams,
  TeamChannelUpdateParams,
  TeamMemberList,
  TeamMemberListParams,
  TeamCardChooseParams,
  TeamMention,
  TeamMentionListParams,
  TeamMessage,
  TeamMessageCreateParams,
  TeamMessageListParams,
  TeamMessageUpdateParams,
  TeamReaction,
  TeamReactionAddParams,
  TeamReactionName,
  TeamReplyListParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class TeamMembers extends APIResource {
  /**
   * Who takes part in a workspace's team chat: its people, then its hosted agents. Their ids open a direct message,
   * join a channel or mention someone (`<@usr_...>`, `<@agt_...>`). `workspace_id` is required for an organization key.
   */
  list(params?: TeamMemberListParams, options?: RequestOptions): APIPromise<TeamMemberList> {
    return this.call("listTeamMembers", { query: params, options });
  }
}

export class TeamChannels extends APIResource {
  /**
   * Creates a public or private channel with a `name` unique in the workspace, or opens a direct message
   * (`kind: dm`) with `members`; a direct message the same people already have is answered as it is.
   */
  create(params: TeamChannelCreateParams, options?: RequestOptions): APIPromise<TeamChannel> {
    return this.call("createTeamChannel", { body: params, options });
  }

  /** Pages the channels the key sees, newest first; filter by `workspace_id` and `kind`, `include_archived`. */
  list(params?: TeamChannelListParams, options?: RequestOptions): PagePromise<TeamChannel> {
    return this.page("listTeamChannels", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<TeamChannel> {
    return this.call("getTeamChannel", { path: { id }, options });
  }

  /** Renames a channel, sets its `topic` (empty clears it) or archives it; a direct message takes only `archived`. */
  update(id: string, params: TeamChannelUpdateParams, options?: RequestOptions): APIPromise<TeamChannel> {
    return this.call("updateTeamChannel", { path: { id }, body: params, options });
  }

  /** The people and hosted agents that are members of the channel, oldest first. */
  listMembers(id: string, options?: RequestOptions): APIPromise<TeamChannelMemberList> {
    return this.call("listTeamChannelMembers", { path: { id }, options });
  }

  /** Adds a person (`usr_...`) or a hosted agent (`agt_...`) of the workspace; the caller's own id joins. */
  addMember(id: string, params: TeamChannelMemberAddParams, options?: RequestOptions): APIPromise<TeamChannelMember> {
    return this.call("addTeamChannelMember", { path: { id }, body: params, options });
  }

  /** Removes a person or a hosted agent (the caller's own id leaves) and answers with the member it was. */
  removeMember(id: string, member: string, options?: RequestOptions): APIPromise<TeamChannelMember> {
    return this.call("removeTeamChannelMember", { path: { id, member }, options });
  }

  /**
   * Moves the caller's read marker forward, to `message_id` or else to the newest root; `unread_count` on the channel
   * list then counts the roots others posted after it. The caller is a person's or a hosted agent's key that is a
   * member of the channel.
   */
  markRead(id: string, params?: TeamChannelReadParams, options?: RequestOptions): APIPromise<TeamChannelMember> {
    return this.call("markTeamChannelRead", { path: { id }, body: params ?? {}, options });
  }
}

export class TeamMessages extends APIResource {
  /**
   * Posts a message to a channel as the key (a person, a hosted agent or the key itself); mentions are written in the
   * text as `<@usr_...>` and `<@agt_...>`, and `thread_id` makes it a reply.
   */
  create(channelId: string, params: TeamMessageCreateParams, options?: RequestOptions): APIPromise<TeamMessage> {
    return this.call("postTeamMessage", { path: { id: channelId }, body: params, options });
  }

  /** Pages the roots of a channel, newest first; read a thread with `listReplies`. */
  list(channelId: string, params?: TeamMessageListParams, options?: RequestOptions): PagePromise<TeamMessage> {
    return this.page("listTeamMessages", { path: { id: channelId }, query: params, options });
  }

  /** One message with its text and mentions; `team_message.*` events never carry the text. */
  retrieve(id: string, options?: RequestOptions): APIPromise<TeamMessage> {
    return this.call("getTeamMessage", { path: { id }, options });
  }

  /** Replaces the text (and the links, when `attachments` is sent) of a message the key wrote. */
  update(id: string, params: TeamMessageUpdateParams, options?: RequestOptions): APIPromise<TeamMessage> {
    return this.call("editTeamMessage", { path: { id }, body: params, options });
  }

  /** Deletes a message the key wrote; a root with replies stays as the thread's placeholder. */
  delete(id: string, options?: RequestOptions): APIPromise<TeamMessage> {
    return this.call("deleteTeamMessage", { path: { id }, options });
  }

  /** Chooses an option of an agent's decision card, as a person; an option with an action is approved. */
  choose(id: string, params: TeamCardChooseParams, options?: RequestOptions): APIPromise<TeamMessage> {
    return this.call("chooseTeamCard", { path: { id }, body: params, options });
  }

  /**
   * Adds the key's reaction (`ack`, `done`, `question`, `thumbs_up`, `thumbs_down`, `eyes`); one given already is
   * answered as it is.
   */
  addReaction(id: string, params: TeamReactionAddParams, options?: RequestOptions): APIPromise<TeamReaction> {
    return this.call("addTeamReaction", { path: { id }, body: params, options });
  }

  /** Removes the key's own reaction of this name and answers with it. */
  removeReaction(id: string, name: TeamReactionName, options?: RequestOptions): APIPromise<TeamReaction> {
    return this.call("removeTeamReaction", { path: { id, name }, options });
  }

  /** Pages the replies of a thread, oldest first; `id` is the root or any reply. */
  listReplies(id: string, params?: TeamReplyListParams, options?: RequestOptions): PagePromise<TeamMessage> {
    return this.page("listTeamReplies", { path: { id }, query: params, options });
  }
}

export class TeamMentions extends APIResource {
  /** Pages the mentions in the channels the key sees, newest first; `mentioned` defaults to the caller. */
  list(params?: TeamMentionListParams, options?: RequestOptions): PagePromise<TeamMention> {
    return this.page("listTeamMentions", { query: params, options });
  }
}

/**
 * A person's daily digest of a workspace: counts of the last 24 hours (mentions, approvals, tasks, conversations) by
 * team chat direct message and email. Only a person's console key subscribes; a person has one per workspace.
 */
export class TeamDigestSubscriptions extends APIResource {
  /** Subscribes the key's person at `local_time` in `timezone`; `agent_id` adds a paragraph from a hosted agent. */
  create(params: DigestSubscriptionCreateParams, options?: RequestOptions): APIPromise<DigestSubscription> {
    return this.call("createDigestSubscription", { body: params, options });
  }

  /** Pages the subscriptions, newest first: a person's own, everyone's for an owner, an admin or an integration key. */
  list(params?: DigestSubscriptionListParams, options?: RequestOptions): PagePromise<DigestSubscription> {
    return this.page("listDigestSubscriptions", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<DigestSubscription> {
    return this.call("getDigestSubscription", { path: { id }, options });
  }

  /** Changes the person's own subscription; `agent_id: null` makes it plain. */
  update(id: string, params: DigestSubscriptionUpdateParams, options?: RequestOptions): APIPromise<DigestSubscription> {
    return this.call("updateDigestSubscription", { path: { id }, body: params, options });
  }

  /** Deletes the person's own subscription; the answer has `status` `deleted`. */
  delete(id: string, options?: RequestOptions): APIPromise<DigestSubscription> {
    return this.call("deleteDigestSubscription", { path: { id }, options });
  }
}

/** `opus.team`: a workspace's team chat of people and hosted agents. */
export class Team {
  readonly members: TeamMembers;
  readonly channels: TeamChannels;
  readonly messages: TeamMessages;
  readonly mentions: TeamMentions;
  /** People's daily digests (`/v1/team/digest_subscriptions`). */
  readonly digestSubscriptions: TeamDigestSubscriptions;

  constructor(transport: Transport) {
    this.members = new TeamMembers(transport);
    this.channels = new TeamChannels(transport);
    this.messages = new TeamMessages(transport);
    this.mentions = new TeamMentions(transport);
    this.digestSubscriptions = new TeamDigestSubscriptions(transport);
  }
}
