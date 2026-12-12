import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { generatedDir, hasGo, INCLUDED_TAGS, loadSpec, publicSpecFile, render } from "../scripts/generate.mjs";
import { operations } from "../src/generated/operations.js";

// Without Go (and without OPUS_OPENAPI_FILE or the public repository's openapi/openapi.json) the document cannot be
// read. Locally that skips the check; in CI it fails, so a stale src/generated/ never merges.
const canBundle = Boolean(process.env.OPUS_OPENAPI_FILE) || existsSync(publicSpecFile) || hasGo();
if (!canBundle && process.env.CI) {
  throw new Error("CI needs Go (or OPUS_OPENAPI_FILE) to check src/generated/ against the OpenAPI document");
}

describe.skipIf(!canBundle)("generated layer", () => {
  it("matches the current OpenAPI document; run `pnpm -C sdks/typescript generate` when this fails", async () => {
    const files = await render(loadSpec());
    for (const [name, content] of Object.entries(files)) {
      expect(readFileSync(join(generatedDir, name), "utf8"), `src/generated/${name} is stale`).toBe(content);
    }
  });
});

describe("operation map", () => {
  it("covers the platform core and the domain tags with the v1 list envelope", () => {
    expect(INCLUDED_TAGS).toEqual([
      "system",
      "usage",
      "billing",
      "ebarimt",
      "email",
      "ai",
      "workspaces",
      "keys",
      "audit",
      "requests",
      "webhooks",
      "events",
      "analytics",
      "widgets",
      "protocols",
      "connections",
      "accounts",
      "connect",
      "inbox",
      "contacts",
      "automations",
      "broadcasts",
      "approvals",
      "team",
      "notification_routes",
      "tasks",
      "forms",
      "knowledge",
      "agents",
      "agent_channel",
      "posts",
      "comments",
      "sms",
      "leads",
      "ads",
      "insights",
      "threads",
      "whatsapp",
      "messenger",
      "test_mode",
    ]);
    const paginated = Object.entries(operations)
      .filter(([, op]) => op.paginated)
      .map(([id]) => id)
      .sort();
    expect(paginated).toEqual([
      "listAIProviderKeys",
      "listAITokenCaps",
      "listAccounts",
      "listAdCampaigns",
      "listAdSets",
      "listAds",
      "listAgentEvalRuns",
      "listAgentEvals",
      "listAgentIdentities",
      "listAgentMemories",
      "listAgentSchedules",
      "listAgentSuggestions",
      "listApiKeys",
      "listApprovals",
      "listAuditEntries",
      "listAutomationRuns",
      "listAutomationVersions",
      "listAutomations",
      "listBillingPayments",
      "listBroadcastRecipients",
      "listBroadcasts",
      "listComments",
      "listConnections",
      "listContactFields",
      "listContactNotes",
      "listContacts",
      "listConversations",
      "listDigestSubscriptions",
      "listEbarimtMerchants",
      "listEbarimtReceipts",
      "listEmailDomains",
      "listEvents",
      "listFormResponses",
      "listFormVersions",
      "listForms",
      "listHostedAgentRuns",
      "listHostedAgents",
      "listKnowledgeBases",
      "listKnowledgeDocuments",
      "listLeadFormLeads",
      "listLeadForms",
      "listLeads",
      "listMessages",
      "listMessengerTemplateLibrary",
      "listMessengerTemplates",
      "listNotificationRoutes",
      "listPlatformPosts",
      "listPosts",
      "listRequests",
      "listSegmentContacts",
      "listSegments",
      "listSmsMessages",
      "listSmsOptOuts",
      "listTaskActivity",
      "listTaskComments",
      "listTasks",
      "listTeamChannels",
      "listTeamMentions",
      "listTeamMessages",
      "listTeamReplies",
      "listThreadsMentions",
      "listThreadsReplies",
      "listWebhookDeliveries",
      "listWebhookEndpoints",
      "listWhatsAppTemplates",
      "listWidgets",
      "listWorkspaces",
    ]);
  });

  it("marks only the writes that take Idempotency-Key", () => {
    expect(operations.createWorkspace.idempotencyKey).toBe(true);
    expect(operations.revokeApiKey.idempotencyKey).toBe(true);
    expect(operations.createApiKey.idempotencyKey).toBe(false);
    expect(operations.createEbarimtReceipt.idempotencyKey).toBe(true);
    expect(operations.createWebhookEndpoint.idempotencyKey).toBe(false);
    expect(operations.sendMessage.idempotencyKey).toBe(true);
    expect(operations.sendSms.idempotencyKey).toBe(true);
    expect(operations.createPost.idempotencyKey).toBe(true);
    expect(operations.connectTelegramBot.idempotencyKey).toBe(false);
    expect(operations.connectDiscordBot.idempotencyKey).toBe(false);
    expect(operations.connectSlackApp.idempotencyKey).toBe(false);
    expect(operations.createConnectSession.idempotencyKey).toBe(false);
    for (const op of Object.values(operations)) {
      if (op.method === "GET") expect(op.idempotencyKey).toBe(false);
    }
  });
});
