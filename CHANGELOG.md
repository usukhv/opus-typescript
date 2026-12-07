# Changelog

All notable changes to `@opusmn/sdk`, the TypeScript SDK of the [Opus API](https://docs.opus.mn). Versions follow
[semantic versioning](https://semver.org); the README's Versioning section says what each part of a version means
and which API version (`Opus-Version`) each release line sends.

## Unreleased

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
