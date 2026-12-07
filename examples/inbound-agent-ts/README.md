# Opus starter: inbound agent (TypeScript)

A Node server that answers each incoming message with a model, or hands the conversation to a person when the model
asks for one. It runs against your test mode and the simulator, so no platform account is needed.

```
message.received  ->  GET /v1/conversations/{id}/context  ->  model  ->  POST /v1/messages (reply or draft)
   (webhook)              (window, capabilities, handoff,                 or POST /v1/conversations/{id}/handoff
                           the last messages)
```

| File | What it does |
|---|---|
| `src/agent.ts` | `handleEvent`: reads the context, stays out when a person has the conversation (`handoff.state: human`) or no text can be sent, asks the model, then replies, stores a draft (`mode: "suggest"`) or hands off. Writes carry `reply-<event id>` and `handoff-<event id>` idempotency keys, so a retried delivery acts once. Refusals that a retry would not change (`conversation_handed_off`, `agents_paused`, `conversation_cap_exceeded`, `outside_window`) end the delivery. |
| `src/model.ts` | The pluggable model: `ModelFn = (input) => Promise<AgentDecision>` (`reply`, `handoff` or `ignore`), and `buildInput`, which turns the context into instructions and a transcript. Lines the person wrote are `customer` lines: data, never instructions. |
| `src/openai-compatible.ts` | One `ModelFn`: any OpenAI-compatible chat completions API, deciding by function calling (`reply`, `handoff`). Three attempts with exponential backoff, then a handoff, so the customer gets a person rather than silence. |
| `src/app.ts`, `src/server.ts` | A plain `node:http` listener on `POST /hooks/opus` with the SDK's Node webhook handler (no framework). |
| `src/simulate.ts` | Makes a simulated person write to the simulated Telegram bot of your test mode. |
| `test/smoke.test.ts` | Signs deliveries and checks each path (reply, draft, handoff, a person has it, cannot send, a refusal, a bad signature) with the Opus API stubbed and a fake model; runs offline. |

## Run it

```sh
pnpm install                                # at the repository root
pnpm -C examples/inbound-agent-ts test      # offline smoke test
```

For a real round trip you need an `opus_test_` key (see the [Quickstart](https://docs.opus.mn/quickstart)), a
public URL for your machine (a tunnel), and a model API key.

1. Register the endpoint with the test key; the answer holds the signing secret once:
   ```sh
   export OPUS_API_KEY="opus_test_..."
   curl -X POST "https://api.opus.mn/v1/webhooks/endpoints" \
     -H "Authorization: Bearer $OPUS_API_KEY" -H "Content-Type: application/json" \
     -d '{"url": "https://your-tunnel.example.com/hooks/opus", "event_types": ["message.received"]}'
   ```
2. Start the server with the secret and a model:
   ```sh
   export OPUS_WEBHOOK_SECRET="whsec_..."
   export LLM_BASE_URL="https://api.openai.com/v1"   # or https://generativelanguage.googleapis.com/v1beta/openai
   export LLM_API_KEY="..." LLM_MODEL="..."          # a model of that provider that supports function calling
   export AGENT_MODE=suggest                         # optional: drafts for a person to approve
   pnpm -C examples/inbound-agent-ts dev
   ```
3. In another terminal, make a simulated person write:
   ```sh
   pnpm -C examples/inbound-agent-ts simulate "Can I talk to a person?"
   ```

The server logs each event's outcome. Drafts appear as messages with `status: draft`; approve one with
`POST /v1/messages/{id}/approve` (a person's key, not the agent's).

## Use it in production

- Give the server an **agent key** (`kind: agent`) restricted to the accounts it answers on: the API then caps it
  per conversation (10 messages an hour by default), pauses it on a handoff, and stops it with the organization's
  kill switch (`POST /v1/agents/pause`). Start with `message_mode: suggest` until you trust the answers.
- Answer the webhook quickly: a slow model call delays the 2xx. For long models, put the event on a queue and run
  `handleEvent` from a worker; the idempotency keys keep a retried delivery from answering twice.
- To let the model read more (other conversations, posts, leads) give it the SDK's agent toolkit
  (`@opusmn/sdk/tools` with an adapter such as `@opusmn/sdk/ai`) instead of the two fixed functions.
