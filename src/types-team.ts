// Names for the generated types of a workspace's team chat (A5 T1, T5) and task board (A5 T3), re-exported by
// types.ts. Members are snake_case, as on the wire.
import type { components, operations } from "./generated/openapi.js";

type Schemas = components["schemas"];
type Query<Op extends keyof operations> = NonNullable<operations[Op]["parameters"]["query"]>;

// Team chat (A5 T1): the people and hosted agents of a workspace, its channels, messages and mentions.
/** A person, a hosted agent or an integration key of the team chat. */
export type TeamRef = Schemas["TeamRef"];
export type TeamMember = Schemas["TeamMember"];
export type TeamMemberList = Schemas["TeamMemberList"];
export type TeamMemberListParams = Query<"listTeamMembers">;
/** A public or private channel, or a direct message. */
export type TeamChannel = Schemas["TeamChannel"];
export type TeamChannelKind = Schemas["TeamChannelKind"];
export type TeamChannelCreateParams = Schemas["CreateTeamChannelParams"];
export type TeamChannelUpdateParams = Schemas["UpdateTeamChannelParams"];
export type TeamChannelListParams = Query<"listTeamChannels">;
export type TeamChannelMember = Schemas["TeamChannelMember"];
export type TeamChannelMemberList = Schemas["TeamChannelMemberList"];
export type TeamChannelMemberAddParams = Schemas["AddTeamChannelMemberParams"];
/** A message of a channel: a root or a reply of its thread. */
export type TeamMessage = Schemas["TeamMessage"];
export type TeamAttachment = Schemas["TeamAttachment"];
export type TeamMessageCreateParams = Schemas["PostTeamMessageParams"];
export type TeamMessageUpdateParams = Schemas["EditTeamMessageParams"];
export type TeamCardChooseParams = Schemas["ChooseTeamCardParams"];
export type TeamMessageListParams = Query<"listTeamMessages">;
export type TeamReplyListParams = Query<"listTeamReplies">;
export type TeamMention = Schemas["TeamMention"];
export type TeamMentionListParams = Query<"listTeamMentions">;
/** A reaction of a person, a hosted agent or a key to a team message, and a message's reactions by name. */
export type TeamReaction = Schemas["TeamReaction"];
export type TeamReactionName = Schemas["TeamReactionName"];
export type TeamReactionSummary = Schemas["TeamReactionSummary"];
export type TeamReactionAddParams = Schemas["AddTeamReactionParams"];
export type TeamChannelReadParams = Schemas["MarkTeamChannelReadParams"];
/** A person's daily digest of a workspace, by team chat direct message and email (A5 T5). */
export type DigestSubscription = Schemas["DigestSubscription"];
export type DigestSubscriptionCreateParams = Schemas["CreateDigestSubscriptionParams"];
export type DigestSubscriptionUpdateParams = Schemas["UpdateDigestSubscriptionParams"];
export type DigestSubscriptionListParams = Query<"listDigestSubscriptions">;

// Task board (A5 T3): tasks, their comments and history, and the states (columns) of a board.
export type Task = Schemas["Task"];
export type TaskSource = Schemas["TaskSource"];
export type TaskSourceType = Schemas["TaskSourceType"];
export type TaskSourceParams = Schemas["TaskSourceInput"];
export type TaskCreateParams = Schemas["CreateTaskParams"];
export type TaskUpdateParams = Schemas["UpdateTaskParams"];
export type TaskMergeParams = Schemas["MergeTaskParams"];
export type TaskListParams = Query<"listTasks">;
export type TaskComment = Schemas["TaskComment"];
export type TaskCommentCreateParams = Schemas["AddTaskCommentParams"];
export type TaskCommentListParams = Query<"listTaskComments">;
/** One entry of a task's append-only history. */
export type TaskActivity = Schemas["TaskActivity"];
export type TaskChange = Schemas["TaskChange"];
export type TaskActivityListParams = Query<"listTaskActivity">;
/** A state (column) of a workspace's task board. */
export type TaskState = Schemas["TaskState"];
export type TaskStateCategory = Schemas["TaskStateCategory"];
export type TaskStateList = Schemas["TaskStateList"];
export type TaskStateCreateParams = Schemas["CreateTaskStateParams"];
export type TaskStateUpdateParams = Schemas["UpdateTaskStateParams"];
export type TaskStateListParams = Query<"listTaskStates">;
