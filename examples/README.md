# Opus starters

Small apps that receive Opus webhooks and answer every message of a simulated person, built on the SDKs of this
repository. Each runs against test mode (an `opus_test_` key, no platform account) and has a smoke test that needs
no network: the Opus API is a stub and the webhook is signed in the test.

| Starter | Stack | Smoke test |
|---|---|---|
| [`nextjs-webhook/`](nextjs-webhook/README.md) | Next.js App Router route, `webhookRouteHandler` | `pnpm -C examples/nextjs-webhook test` |
| [`express/`](express/README.md) | Express 5, `expressWebhookHandler` | `pnpm -C examples/express test` |

Inbound agents: the same webhook, then `GET /v1/conversations/{id}/context`, a model through a pluggable function,
and a reply (or a draft in suggest mode) with `POST /v1/messages`, or a handoff to a person when the model asks
for one. Offline smoke tests with a fake model.

| Starter | Stack | Smoke test |
|---|---|---|
| [`inbound-agent-ts/`](inbound-agent-ts/README.md) | Node `http`, TypeScript SDK, any OpenAI-compatible model | `pnpm -C examples/inbound-agent-ts test` |
| [`n8n/`](n8n/README.md) | n8n 2 workflow JSON (import from file) | `pnpm -C examples/n8n test` |

Automation starters: an [automation rule](https://docs.opus.mn/automations) does what Opus can do on the
server, and the starter's code does what needs a model, a search or a decision. Each creates its rules disabled,
dry-runs them (`POST /v1/automations/{id}/test`) and enables them only when every action would run; each README
lists the scopes its key needs.

| Starter | Stack | Smoke test |
|---|---|---|
| [`automation-comment-to-dm-ts/`](automation-comment-to-dm-ts/README.md) | Comment-to-DM rule with `notify`; the backend redeems the reply token grant and an agent answers follow-ups with the toolkit of that token (TypeScript) | `pnpm -C examples/automation-comment-to-dm-ts test` |
| [`automation-story-mention-thanks/`](automation-story-mention-thanks/README.md) | Rule that thanks Instagram story mentions, with a webhook fallback (TypeScript) | `pnpm -C examples/automation-story-mention-thanks test` |
| [`automation-lead-qualify/`](automation-lead-qualify/README.md) | Keyword or link starts questions in Mongolian; answers to contact fields and tags, then a handoff (TypeScript) | `pnpm -C examples/automation-lead-qualify test` |

`testdata/message-received.json` is the event the tests deliver; it is a valid `message.received` of API
version `2026-12-01` (the Python tests parse it into the SDK's model). `testdata/conversation-context.json` is the
context of its conversation, as `GET /v1/conversations/{id}/context` answers it. The automation starters add
`automation-matched.json` (a comment-to-DM run with a reply token grant), `automation.json` and
`automation-test.json` (a rule and its dry run), `reply-token.json` and `me-reply-token.json` (a redeemed grant and
`GET /v1/me` with that token) and `story-mention-received.json`; all parse into the Python SDK's models.

The flow each starter shows, end to end:

1. A person writes to a connected account; in test mode `POST /v1/test_helpers/messages` (each starter's `simulate`
   script) plays that person.
2. Opus sends `message.received` to the registered endpoint, signed with its `whsec_` secret.
3. The SDK verifies the signature on the raw body and hands over the typed event.
4. The starter answers with `POST /v1/messages` to the event's conversation, with an `Idempotency-Key` of
   `reply-<event id>`, so a retried delivery is answered once.

The docs: [Quickstart](https://docs.opus.mn/quickstart), [SDKs and tools](https://docs.opus.mn/sdks),
[Webhooks](https://docs.opus.mn/webhooks).
