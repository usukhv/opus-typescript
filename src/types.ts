// Names for the generated types of the resources this SDK covers. Members are snake_case, as on the wire.
import type { components, operations } from "./generated/openapi.js";
import type { EVENT_TYPES } from "./generated/operations.js";

type Schemas = components["schemas"];
type Query<Op extends keyof operations> = NonNullable<operations[Op]["parameters"]["query"]>;
/** The JSON body of an operation whose body is declared inline, without a named schema. */
type Body<Op extends keyof operations> = NonNullable<operations[Op]["requestBody"]>["content"]["application/json"];

export type Me = Schemas["Me"];
export type Organization = Schemas["Organization"];
export type TodayUsage = Schemas["TodayUsage"];
export type Scope = Schemas["Scope"];

export type ApiKey = Schemas["ApiKey"];
export type CreatedApiKey = Schemas["CreatedApiKey"];
export type ApiKeyCreateParams = Schemas["CreateApiKeyParams"];
export type ApiKeyListParams = Query<"listApiKeys">;
export type ApiKeyPreset = Schemas["ApiKeyPreset"];
export type ApiKeyPresetId = Schemas["ApiKeyPresetId"];
export type ApiKeyPresetList = Schemas["ApiKeyPresetList"];

export type Workspace = Schemas["Workspace"];
export type WorkspaceCreateParams = Schemas["CreateWorkspaceParams"];
export type WorkspaceUpdateParams = Schemas["UpdateWorkspaceParams"];
export type WorkspaceOutcomeRules = Schemas["WorkspaceOutcomeRules"];
export type WorkspaceListParams = Query<"listWorkspaces">;

export type WebhookEndpoint = Schemas["WebhookEndpoint"];
export type CreatedWebhookEndpoint = Schemas["CreatedWebhookEndpoint"];
export type WebhookEndpointCreateParams = Schemas["CreateWebhookEndpointParams"];
export type WebhookEndpointListParams = Query<"listWebhookEndpoints">;
export type WebhookDelivery = Schemas["WebhookDelivery"];
export type WebhookDeliveryListParams = Query<"listWebhookDeliveries">;
export type WebhookEndpointUpdateParams = Schemas["UpdateWebhookEndpointParams"];
export type WebhookSecretRotateParams = Schemas["RotateWebhookSecretParams"];

export type WebhookEndpointStats = Schemas["WebhookEndpointStats"];
export type WebhookEndpointStatsParams = Query<"getWebhookEndpointStats">;

/** Any event of the event log and of webhook deliveries: a union discriminated by `type`. */
export type Event = Schemas["Event"];
/** Every event type, open: the known ones or any string, because the API may add types within a version. */
export type EventType = Schemas["EventType"];
/** The event types this SDK has a type for. */
export type KnownEventType = (typeof EVENT_TYPES)[number];
/** The event of one type: `EventOf<"message.received">`. */
export type EventOf<T extends KnownEventType> = Extract<Event, { type: T }>;
/** What `webhooks.unwrap` returns: the event of a delivery, the same object as in the event log. */
export type WebhookEvent = Event;
export type TestPingEvent = Schemas["TestPingEvent"];
export type EventListParams = Query<"listEvents">;

export type AnalyticsSummary = Schemas["AnalyticsSummary"];
export type AnalyticsSummaryParams = Query<"getAnalyticsSummary">;
export type AnalyticsRequestBucket = Schemas["AnalyticsRequestBucket"];
export type AnalyticsRequestBucketList = Schemas["AnalyticsRequestBucketList"];
export type AnalyticsRequestsParams = Query<"listAnalyticsRequests">;
export type AnalyticsMessageBucket = Schemas["AnalyticsMessageBucket"];
export type AnalyticsMessageBucketList = Schemas["AnalyticsMessageBucketList"];
export type AnalyticsMessagesParams = Query<"listAnalyticsMessages">;
export type AnalyticsWebhookEndpointTotals = Schemas["AnalyticsWebhookEndpointTotals"];
export type AnalyticsWebhookEndpointTotalsList = Schemas["AnalyticsWebhookEndpointTotalsList"];
export type AnalyticsWebhooksParams = Query<"listAnalyticsWebhooks">;
export type AnalyticsAutomationBucket = Schemas["AnalyticsAutomationBucket"];
export type AnalyticsAutomationBucketList = Schemas["AnalyticsAutomationBucketList"];
export type AnalyticsAutomationsParams = Query<"listAnalyticsAutomations">;
export type AnalyticsBroadcastBucket = Schemas["AnalyticsBroadcastBucket"];
export type AnalyticsBroadcastBucketList = Schemas["AnalyticsBroadcastBucketList"];
export type AnalyticsBroadcastsParams = Query<"listAnalyticsBroadcasts">;
export type AnalyticsOutcomeBucket = Schemas["AnalyticsOutcomeBucket"];
export type AnalyticsOutcomeBucketList = Schemas["AnalyticsOutcomeBucketList"];
export type AnalyticsOutcomesParams = Query<"listAnalyticsOutcomes">;
export type AnalyticsProtocolBucket = Schemas["AnalyticsProtocolBucket"];
export type AnalyticsProtocolBucketList = Schemas["AnalyticsProtocolBucketList"];
export type AnalyticsProtocolsParams = Query<"listAnalyticsProtocols">;
export type Protocol = Schemas["Protocol"];
export type ProtocolList = Schemas["ProtocolList"];
export type ProtocolListParams = Query<"listProtocols">;
export type UpdateProtocolParams = Schemas["UpdateProtocolParams"];
export type Connection = Schemas["Connection"];
export type ConnectionListParams = Query<"listConnections">;
export type Widget = Schemas["Widget"];
export type WidgetListParams = Query<"listWidgets">;
export type CreateWidgetParams = Schemas["CreateWidgetParams"];
export type UpdateWidgetParams = Schemas["UpdateWidgetParams"];
export type EmailDomain = Schemas["EmailDomain"];
export type EmailDomainListParams = Query<"listEmailDomains">;
export type CreateEmailDomainParams = Schemas["CreateEmailDomainParams"];
export type CreateEmailInboxParams = Schemas["CreateEmailInboxParams"];

export type AuditEntry = Schemas["AuditEntry"];
export type AuditListParams = Query<"listAuditEntries">;

export type LoggedRequest = Schemas["LoggedRequest"];
export type RequestListParams = Query<"listRequests">;

export type UsageTotal = Schemas["UsageTotal"];
export type UsageTotalList = Schemas["UsageTotalList"];
export type UsageParams = Query<"getUsage">;

export type Money = Schemas["Money"];
export type BillingBalance = Schemas["BillingBalance"];
export type BillingPayment = Schemas["BillingPayment"];
export type BillingPaymentListParams = Query<"listBillingPayments">;
export type BillingPlan = Schemas["BillingPlan"];
export type BillingSubscription = Schemas["BillingSubscription"];
export type BillingUsage = Schemas["BillingUsage"];
export type BillingUsageList = Schemas["BillingUsageList"];
export type BillingUsageParams = Query<"listBillingUsage">;
export type SetBillingSpendLimitParams = Schemas["SetBillingSpendLimitParams"];
export type BillingWorkspaceSpendLimit = Schemas["BillingWorkspaceSpendLimit"];
export type SimulateBillingBalanceParams = Schemas["SimulateBillingBalanceParams"];

export type AIModel = Schemas["AIModel"];
export type AIModelList = Schemas["AIModelList"];
export type ChatCompletion = Schemas["ChatCompletion"];
export type ChatCompletionCreateParams = Omit<Schemas["CreateChatCompletionParams"], "stream" | "stream_options">;
export type Embeddings = Schemas["Embeddings"];
export type EmbeddingCreateParams = Schemas["CreateEmbeddingsParams"];
export type AIProviderKey = Schemas["AIProviderKey"];
export type AIProviderKeyCreateParams = Schemas["CreateAIProviderKeyParams"];
export type AIProviderKeyUpdateParams = Schemas["UpdateAIProviderKeyParams"];
export type AIProviderKeyListParams = Query<"listAIProviderKeys">;
export type AITokenCap = Schemas["AITokenCap"];
export type AITokenCapListParams = Query<"listAITokenCaps">;
export type AITokenCapSetParams = Schemas["SetAITokenCapParams"];

export type EbarimtMerchant = Schemas["EbarimtMerchant"];
export type EbarimtMerchantListParams = Query<"listEbarimtMerchants">;
export type CreateEbarimtMerchantParams = Schemas["CreateEbarimtMerchantParams"];
export type EbarimtMerchantVerification = Schemas["EbarimtMerchantVerification"];
export type CreateEbarimtMerchantVerificationParams = Schemas["CreateEbarimtMerchantVerificationParams"];
export type EbarimtTaxpayer = Schemas["EbarimtTaxpayer"];
export type EbarimtReceipt = Schemas["EbarimtReceipt"];
export type EbarimtReceiptItem = Schemas["EbarimtReceiptItem"];
export type EbarimtReceiptListParams = Query<"listEbarimtReceipts">;
export type CreateEbarimtReceiptParams = Schemas["CreateEbarimtReceiptParams"];

export type LastError = Schemas["LastError"];

export type Account = Schemas["Account"];
export type AccountListParams = Query<"listAccounts">;
export type AccountUpdateParams = Schemas["UpdateAccountParams"];
export type AccountLink = Schemas["AccountLink"];
/** The ref and, on WhatsApp, the prefilled text of a deep link; the SDK asks for JSON (no `format`). */
export type AccountLinkParams = Omit<Query<"getAccountLink">, "format">;
export type TelegramBotConnectParams = Schemas["ConnectTelegramBotParams"];
export type DiscordBotConnectParams = Schemas["ConnectDiscordBotParams"];
export type SlackAppConnectParams = Schemas["ConnectSlackAppParams"];
export type LineChannelConnectParams = Schemas["ConnectLineChannelParams"];
export type ViberBotConnectParams = Schemas["ConnectViberBotParams"];
export type TeamsBotConnectParams = Schemas["ConnectTeamsBotParams"];
export type ConnectSession = Schemas["ConnectSession"];
export type CreatedConnectSession = Schemas["CreatedConnectSession"];
export type ConnectSessionCreateParams = Schemas["CreateConnectSessionParams"];
/** The Get Started button, greeting, ice breakers and menu (Messenger, Instagram) or commands (Telegram) of an account. */
export type MessagingProfile = Schemas["MessagingProfile"];
/** The whole messaging profile to set; a field left out is removed from the platform. */
export type MessagingProfileUpdateParams = Schemas["PutMessagingProfileParams"];

export type Conversation = Schemas["Conversation"];
export type ConversationListParams = Query<"listConversations">;
export type ConversationUpdateParams = Schemas["UpdateConversationParams"];
export type Message = Schemas["Message"];
export type EntryPoint = Schemas["EntryPoint"];
export type MessageListParams = Query<"listMessages">;
/** The message to send, with the server-side `wait` (seconds, 0 to 30) of the operation's query. */
export type MessageSendParams = Schemas["SendMessageParams"] & Query<"sendMessage">;
/** A message to a conversation or to a person on a channel, with `wait` and `include` of the operation's query. */
export type MessageCreateParams = Schemas["CreateMessageParams"] & Query<"createMessage">;
export type SendChannelData = Schemas["SendChannelData"];
export type MessageChannelData = Schemas["MessageChannelData"];
/** A choice under a message; its payload comes back when the person taps it. */
export type QuickReply = Schemas["QuickReply"];
/** A postback, url or phone button of a message. */
export type MessageButton = Schemas["MessageButton"];
/** The rich content a message was sent with (quick replies, buttons, layouts). */
export type MessageInteractive = Schemas["MessageInteractive"];
export type ConversationContext = Schemas["ConversationContext"];
export type ConversationContextParams = Query<"getConversationContext">;
export type MessagingCapabilities = Schemas["MessagingCapabilities"];
export type Contact = Schemas["Contact"];
export type ContactIdentity = Schemas["ContactIdentity"];
export type ContactListParams = Query<"listContacts">;
export type ContactUpdateParams = Schemas["UpdateContactParams"];
export type ContactAddTagsParams = Schemas["AddContactTagsParams"];
export type ContactFilter = Schemas["ContactFilter"];
export type ContactBulkTagParams = Schemas["BulkTagContactsParams"];
export type ContactBulkTag = Schemas["ContactBulkTag"];
export type ContactSubscription = Schemas["ContactSubscription"];
export type ContactSubscriptionList = Schemas["ContactSubscriptionList"];
export type ContactSubscriptionsSetParams = Schemas["SetContactSubscriptionsParams"];
/** What `contacts.delete` answers: the contact as it was, `status: deleted`. */
export type DeletedContact = Schemas["DeletedContact"];
/** A note about a contact (A3): who wrote it, whether it is trusted and when it expires. */
export type ContactNote = Schemas["ContactNote"];
export type ContactNoteCreateParams = Schemas["CreateContactNoteParams"];
export type ContactNoteListParams = Query<"listContactNotes">;
export type ContactField = Schemas["ContactField"];
export type ContactFieldCreateParams = Schemas["CreateContactFieldParams"];
export type ContactFieldUpdateParams = Schemas["UpdateContactFieldParams"];
export type ContactFieldListParams = Query<"listContactFields">;
export type ContactImport = Schemas["ContactImport"];
export type ContactImportCreateParams = Schemas["CreateContactImportParams"];
export type Segment = Schemas["Segment"];
export type SegmentCreateParams = Schemas["CreateSegmentParams"];
export type SegmentUpdateParams = Schemas["UpdateSegmentParams"];
export type SegmentListParams = Query<"listSegments">;
export type SegmentContactListParams = Query<"listSegmentContacts">;
/** A rule: on `on` events whose `match` holds, its `actions` run in order. */
export type Automation = Schemas["Automation"];
export type AutomationTrigger = Schemas["AutomationTrigger"];
export type AutomationMatch = Schemas["AutomationMatch"];
export type AutomationMatchInput = Schemas["AutomationMatchInput"];
/** One step of a rule: `type` and the members of its type. */
export type AutomationAction = Schemas["AutomationAction"];
export type AutomationLimits = Schemas["AutomationLimits"];
export type AutomationCreateParams = Schemas["CreateAutomationParams"];
export type AutomationUpdateParams = Schemas["UpdateAutomationParams"];
export type AutomationListParams = Query<"listAutomations">;
export type AutomationRun = Schemas["AutomationRun"];
export type AutomationActionResult = Schemas["AutomationActionResult"];
export type AutomationRunListParams = Query<"listAutomationRuns">;
export type AutomationStats = Schemas["AutomationStats"];
export type AutomationStatsParams = Query<"getAutomationStats">;
export type AutomationVersion = Schemas["AutomationVersion"];
export type AutomationVersionListParams = Query<"listAutomationVersions">;
/** What a rule would do on an event, from a dry run. */
export type AutomationTest = Schemas["AutomationTest"];
/** `event_id` or `sample`, one of them. */
export type AutomationTestParams = Schemas["TestAutomationParams"];
/** An account's bot disclosure and automated private reply budget. */
export type AutomationSettings = Schemas["AutomationSettings"];
/** The whole settings to set; a member left out goes back to its default. */
export type AutomationSettingsUpdateParams = Schemas["PutAutomationSettingsParams"];
/** One message to an audience of contacts on one account, with its status and counts. */
export type Broadcast = Schemas["Broadcast"];
export type BroadcastStatus = Schemas["BroadcastStatus"];
export type BroadcastCounts = Schemas["BroadcastCounts"];
/** The body of a broadcast and of its dry run. */
export type BroadcastCreateParams = Schemas["CreateBroadcastParams"];
export type BroadcastListParams = Query<"listBroadcasts">;
/** What a broadcast would do now: the contacts by decision, a sample and the cost. */
export type BroadcastDryRun = Schemas["BroadcastDryRun"];
/** One contact of a started broadcast with its outcome. */
export type BroadcastRecipient = Schemas["BroadcastRecipient"];
export type BroadcastRecipientListParams = Query<"listBroadcastRecipients">;
/** What waits for a person's decision: an agent's draft, a broadcast or an e-barimt void (A1). */
export type Approval = Schemas["Approval"];
export type ApprovalListParams = Query<"listApprovals">;
export type ApprovalApproveParams = Schemas["ApproveApprovalParams"];
export type ApprovalRejectParams = Schemas["RejectApprovalParams"];
/** A Slack or Teams channel that gets a workspace's approval and handoff cards (A4). */
export type NotificationRoute = Schemas["NotificationRoute"];
export type NotificationRouteKind = Schemas["NotificationRouteKind"];
export type NotificationRouteCreateParams = Schemas["CreateNotificationRouteParams"];
export type NotificationRouteUpdateParams = Schemas["UpdateNotificationRouteParams"];
export type NotificationRouteListParams = Query<"listNotificationRoutes">;

// Team chat and the task board (A5): in types-team.ts.
export type * from "./types-team.js";

/** A chat form, survey or quiz asked in a conversation, with its newest definition. */
export type Form = Schemas["Form"];
export type FormCreateParams = Schemas["CreateFormParams"];
export type FormUpdateParams = Schemas["UpdateFormParams"];
export type FormListParams = Query<"listForms">;
/** A saved version of a form. */
export type FormVersion = Schemas["FormVersion"];
export type FormVersionListParams = Query<"listFormVersions">;
export type FormTestParams = Schemas["TestFormParams"];
/** A dry run of a form: what each question shows on the channel and how the answers were taken. */
export type FormTestResult = Schemas["FormTestResult"];
/** One person's run through a form in a conversation. */
export type FormSession = Schemas["FormSession"];
export type FormSessionStartParams = Schemas["StartFormSessionParams"];
/** The answers of a completed session. */
export type FormResponse = Schemas["FormResponse"];
export type FormResponseListParams = Query<"listFormResponses">;
export type FormAnswer = Schemas["FormAnswer"];
export type FormQuestion = Schemas["FormQuestion"];

// Knowledge bases (KB1-KB2).
export type KnowledgeBase = Schemas["KnowledgeBase"];
export type KnowledgeBaseCreateParams = Schemas["CreateKnowledgeBaseParams"];
export type KnowledgeBaseUpdateParams = Schemas["UpdateKnowledgeBaseParams"];
export type KnowledgeBaseListParams = Query<"listKnowledgeBases">;
export type KnowledgeDocument = Schemas["KnowledgeDocument"];
export type KnowledgeDocumentCreateParams = Schemas["CreateKnowledgeDocumentParams"];
export type KnowledgeDocumentListParams = Query<"listKnowledgeDocuments">;
export type KnowledgeSearchParams = Schemas["KnowledgeSearchParams"];
export type KnowledgeSearchResult = Schemas["KnowledgeSearchResult"];
export type KnowledgeSearchHit = Schemas["KnowledgeSearchHit"];
/** A hosted agent that Opus runs on messages, comments and leads. */
export type HostedAgent = Schemas["HostedAgent"];
export type HostedAgentCreateParams = Schemas["CreateHostedAgentParams"];
export type HostedAgentUpdateParams = Schemas["UpdateHostedAgentParams"];
export type HostedAgentEmployParams = Schemas["EmployHostedAgentParams"];
export type HostedAgentListParams = Query<"listHostedAgents">;
/** One run of a hosted agent, with its steps when read alone. */
export type AgentRun = Schemas["AgentRun"];
export type AgentRunListParams = Query<"listHostedAgentRuns">;
/** P3's decisions per topic and the replies a threshold would have sent. */
export type AgentApprovalStats = Schemas["AgentApprovalStats"];
export type AgentApprovalStatsParams = Query<"getHostedAgentApprovalStats">;
/** A schedule of a hosted agent: a cron slot in a timezone that runs the agent for its target contacts (A3). */
export type AgentSchedule = Schemas["AgentSchedule"];
export type AgentScheduleTargetParams = Schemas["AgentScheduleTargetParams"];
export type AgentScheduleCreateParams = Schemas["CreateAgentScheduleParams"];
export type AgentScheduleUpdateParams = Schemas["UpdateAgentScheduleParams"];
export type AgentScheduleListParams = Query<"listAgentSchedules">;
/** A change the agent's daily review suggests from the drafts people edited or rejected (A3). */
export type AgentSuggestion = Schemas["AgentSuggestion"];
export type AgentSuggestionListParams = Query<"listAgentSuggestions">;
export type AgentSuggestionAcceptParams = Body<"acceptAgentSuggestion">;
/** A memory of a hosted agent or a workspace: proposed for review, then active, pinned or rejected (A5 T5). */
export type AgentMemory = Schemas["AgentMemory"];
export type AgentMemoryCreateParams = Schemas["CreateAgentMemoryParams"];
export type AgentMemoryUpdateParams = Schemas["UpdateAgentMemoryParams"];
export type AgentMemoryDecideParams = Schemas["DecideAgentMemoryParams"];
export type AgentMemoryListParams = Query<"listAgentMemories">;
/** An eval set of a hosted agent and one run of it (AG3). */
export type AgentEval = Schemas["AgentEval"];
export type AgentEvalCreateParams = Schemas["CreateAgentEvalParams"];
export type AgentEvalListParams = Query<"listAgentEvals">;
export type AgentEvalRun = Schemas["AgentEvalRun"];
export type AgentEvalRunListParams = Query<"listAgentEvalRuns">;
/** An agent identity of the agent channel: a hosted agent, your own agent or an external A2A agent. */
export type AgentIdentity = Schemas["AgentIdentity"];
export type AgentIdentityCreateParams = Schemas["CreateAgentIdentityParams"];
export type AgentIdentityUpdateParams = Schemas["UpdateAgentIdentityParams"];
export type AgentIdentityListParams = Query<"listAgentIdentities">;
/** A call of another agent and its answer. */
export type AgentCall = Schemas["AgentCall"];
export type AgentCallCreateParams = Schemas["CreateAgentCallParams"];
export type SmsKeywordResult = Schemas["SmsKeywordResult"];
export type SimulateInboundSmsParams = Schemas["SimulateInboundSmsParams"];
export type ConversationHandoff = Schemas["ConversationHandoff"];
export type ConversationHandoffResult = Schemas["ConversationHandoffResult"];
export type HandoffParams = Schemas["HandoffParams"];
export type ResumeConversationParams = Schemas["ResumeConversationParams"];
export type ConversationOutcome = Schemas["ConversationOutcome"];
export type ConversationOutcomeResult = Schemas["ConversationOutcomeResult"];
export type ResolveConversationParams = Schemas["ResolveConversationParams"];
/** A person's approval of a draft, with the server-side `wait` (seconds, 0 to 30) of the operation's query. */
export type MessageApproveParams = Schemas["ApproveMessageParams"] & Query<"approveMessage">;
export type MessageRejectParams = Schemas["RejectMessageParams"];
export type ReplyToken = Schemas["ReplyToken"];
export type ReplyTokenCreateParams = Schemas["CreateReplyTokenParams"];
export type AgentControls = Schemas["AgentControls"];
export type AgentsPauseParams = Schemas["PauseAgentsParams"];

export type Post = Schemas["Post"];
export type PostGroup = Schemas["PostGroup"];
export type PostCreateParams = Schemas["CreatePostParams"];
export type PostUpdateParams = Schemas["UpdatePostParams"];
export type PostListParams = Query<"listPosts">;

export type Comment = Schemas["Comment"];
export type CommentListParams = Query<"listComments">;
export type CommentTextParams = Schemas["TextRequest"];

export type SmsMessage = Schemas["SmsMessage"];
export type SmsSendParams = Schemas["SendSmsParams"];
export type SmsMessageListParams = Query<"listSmsMessages">;
export type SmsEstimate = Schemas["SmsEstimate"];
export type SmsEstimateParams = Schemas["EstimateSmsParams"];
export type SmsSenderList = Schemas["SmsSenderList"];
export type SmsOptOut = Schemas["SmsOptOut"];
export type SmsOptOutAddParams = Schemas["AddSmsOptOutParams"];
export type SmsOptOutListParams = Query<"listSmsOptOuts">;
export type SmsOtp = Schemas["SmsOtp"];
export type SmsOtpSendParams = Schemas["SendSmsOtpParams"];
export type SmsOtpVerifyParams = Schemas["VerifySmsOtpParams"];

export type Lead = Schemas["Lead"];
export type LeadListParams = Query<"listLeads">;
export type LeadForm = Schemas["LeadForm"];
export type LeadFormCreateParams = Schemas["CreateLeadFormParams"];
export type LeadFormListParams = Query<"listLeadForms">;
export type PlatformLead = Schemas["PlatformLead"];
export type LeadFormLeadListParams = Query<"listLeadFormLeads">;
export type LeadFormSettings = Schemas["LeadFormSettings"];
export type LeadFormSettingsPutParams = Schemas["PutLeadFormSettingsParams"];
export type ConversionEvent = Schemas["ConversionEvent"];
export type ConversionEventSendParams = Schemas["SendConversionEventParams"];

export type AdObject = Schemas["AdObject"];
export type AdObjectListParams = Query<"listAdCampaigns">;
export type AdCampaignCreateParams = Schemas["CreateAdCampaignParams"];
export type AdSetCreateParams = Schemas["CreateAdSetParams"];
export type AdCreateParams = Schemas["CreateAdParams"];
export type AdObjectUpdateParams = Schemas["UpdateAdObjectParams"];
export type AdInsightList = Schemas["AdInsightList"];
export type AdInsightParams = Query<"getAdInsights">;
export type WelcomeMessageFlow = Schemas["WelcomeMessageFlow"];
export type WelcomeMessageFlowList = Schemas["WelcomeMessageFlowList"];
export type WelcomeMessageFlowCreateParams = Schemas["CreateWelcomeMessageFlowParams"];
export type WelcomeMessageFlowDeleted = Schemas["WelcomeMessageFlowDeleted"];

export type MetricList = Schemas["MetricList"];
export type AccountInsightParams = Query<"getAccountInsights">;
export type PostInsightParams = Query<"getPostInsights">;
export type PlatformPostInsightParams = Query<"getPlatformPostInsights">;
export type PlatformPost = Schemas["PlatformPost"];
export type PlatformPostListParams = Query<"listPlatformPosts">;

export type ThreadsReply = Schemas["ThreadsReply"];
export type ThreadsReplyListParams = Query<"listThreadsReplies">;
export type ThreadsMentionListParams = Query<"listThreadsMentions">;
export type ThreadsReplyCreateParams = Schemas["CreateThreadsReplyParams"];
export type ThreadsReplyJob = Schemas["ThreadsReplyJob"];
export type ThreadsReplyVisibility = Schemas["ThreadsReplyVisibility"];

export type WhatsAppPhone = Schemas["WhatsAppPhone"];
export type WhatsAppTemplate = Schemas["WhatsAppTemplate"];
export type WhatsAppTemplateCreateParams = Schemas["CreateWhatsAppTemplateParams"];
export type WhatsAppTemplateListParams = Query<"listWhatsAppTemplates">;
export type WhatsAppConversationStart = Schemas["WhatsAppConversationStart"];
export type WhatsAppConversationStartParams = Schemas["StartWhatsAppConversationParams"];

export type SimulatedEvent = Schemas["SimulatedEvent"];
export type SimulateMessageParams = Schemas["SimulateMessageParams"];
export type SimulateFormAnswerParams = Schemas["SimulateFormAnswerParams"];
export type SimulateCommentParams = Schemas["SimulateCommentParams"];
export type SimulateLeadParams = Schemas["SimulateLeadParams"];
export type SimulateMessengerEventParams = Schemas["SimulateMessengerEventParams"];
export type Sandbox = Schemas["Sandbox"];
export type SandboxClaim = Schemas["SandboxClaim"];
export type SandboxClaimParams = Schemas["ClaimSandboxParams"];

export type { components, operations, paths } from "./generated/openapi.js";
