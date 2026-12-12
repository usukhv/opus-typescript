# Changelog

All notable changes to `@opusmn/sdk`, the TypeScript SDK of the [Opus API](https://docs.opus.mn). Versions follow
[semantic versioning](https://semver.org); the README's Versioning section says what each part of a version means
and which API version (`Opus-Version`) each release line sends.

## Unreleased

## 0.2.0 (2026-12-12)

- The `not_agent_manager` reason of `insufficient_scope`: a daily digest's `agent_id` names an agent the person neither
  manages nor oversees as an owner or admin.
- The `team_channel.member_removed` event model, and the `not_card_approver` error code (a decision card with an approver is
  decided only by that person, an owner or an admin).
- Team chat reactions and read markers (A5 T4): `opus.team.messages.addReaction()` and `.removeReaction()`
  (`POST /v1/team/messages/{id}/reactions`, `DELETE .../reactions/{name}`) and `opus.team.channels.markRead()`
  (`POST /v1/team/channels/{id}/read`); team channel models carry `unread_count` and `last_read_at`, messages
  `reactions`, channel members `last_read_message_id`.
- Agent memory and daily digest (A5 T5): `opus.ai.memories` (`create`, `list`, `retrieve`, `update`, `delete`, `decide`;
  `/v1/ai/memories`, scope `memories:write`) and `opus.team.digestSubscriptions` (`create`, `list`, `retrieve`, `update`,
  `delete`; `/v1/team/digest_subscriptions`); events `memory.proposed`, `memory.decided`; a team message's author may be
  `system`.
- AI employees (A5 T2): `opus.team.messages.choose` picks an option of an agent's decision card, `opus.ai.agents.employ()` pauses,
  resumes or dismisses an agent; hosted agent models carry the persona, `employment` and `manager_user_id`.
- `opus.approvals` (`list`, `retrieve`, `approve`, `reject`): what waits for a person (an agent's draft, a
  broadcast, an e-barimt void) in one list, and `opus.ai.agents.approvalStats()` for a hosted agent's approval settings. Models follow
  the current API: `approval` on hosted agents, `signals` on agent runs, the `check` step and the `approval.requested`
  and `approval.resolved` events.
- `opus.team` (team chat: `members.list`, `channels.create/list/retrieve/update/listMembers/addMember/removeMember`,
  `messages.create/list/retrieve/update/delete/listReplies`, `mentions.list`), `opus.tasks`
  (`create`, `list`, `retrieve`, `update`, `delete`, `merge`, `listComments`, `addComment`, `listActivity`) with
  `opus.taskStates` (`list`, `create`, `update`, `delete`), and `opus.notificationRoutes` (Slack and Teams channels for
  approval and handoff cards).
- Hosted agent schedules and suggestions: `opus.ai.agents.createSchedule()`, `.listSchedules()`, `.listSuggestions()`,
  `opus.ai.agentSchedules` (`retrieve`, `update`, `delete`) and `opus.ai.agentSuggestions` (`retrieve`, `accept`,
  `dismiss`); contact notes (`opus.contacts.listNotes()`, `.createNote()`, `.deleteNote()`) and `opus.contacts.delete()`.
  Models follow the current API: the approval kind `agent_action`, the `team_message.*`, `mention.created`, `task.*`,
  `task_comment.created` and `contact.deleted` events.

## 0.1.1 (2026-12-07)

- Published from GitHub Actions through npm trusted publishing, with provenance. No code changes.

## 0.1.0 (2026-12-07)

First public release, a preview (0.x): the SDK's own interface may still change in a minor release, which says so
here.

- `Opus` client for API version `2026-12-01`, generated from the Opus OpenAPI document: the platform core (the
  calling key, workspaces, API keys, webhooks, the event log, the audit log, the request log, usage, billing and
  analytics) and the domain resources (accounts, connect sessions, conversations, messages, contacts, posts,
  comments, SMS, email, automations, broadcasts, forms, knowledge bases, the AI gateway, hosted agents, e-barimt
  receipts and the Meta resources).
- Retries with backoff, an automatic `Idempotency-Key` on every write, cursor pagination, typed errors with the
  API's fix hints, and `opus.request()` for operations newer than the SDK.
- Webhook toolkit: Standard Webhooks and `Opus-Signature` verification with secret rotation, typed events, and
  receivers for Next.js (`webhookRouteHandler`) and Express (`expressWebhookHandler`).
- Test mode helpers for `opus_test_` keys.
- Agent toolkit (`@opusmn/sdk/tools`) with the Opus MCP server's tool catalogue, and adapters for the Vercel AI SDK
  (`@opusmn/sdk/ai`), OpenAI Agents (`@opusmn/sdk/openai-agents`), LangChain (`@opusmn/sdk/langchain`) and Mastra
  (`@opusmn/sdk/mastra`).
- No runtime dependencies: Node.js 20+, Bun, Deno, Cloudflare Workers and Vercel Edge; ESM and CommonJS builds.
