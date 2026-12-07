# Opus starter: Next.js webhook receiver

A Next.js (App Router) app with one route, `POST /api/opus`, that receives Opus webhooks, verifies their signature
with the TypeScript SDK and answers every incoming message in its conversation. It runs against your test mode, so
no platform account is needed.

| File | What it does |
|---|---|
| `app/api/opus/route.ts` | The route: `export const POST = createWebhookRoute()`. |
| `lib/handler.ts` | `webhookRouteHandler` from the SDK, with an API client made on first use (so `next build` needs no key). |
| `lib/reply.ts` | On `message.received`, sends a fixed reply with `opus.messages.create`, with an idempotency key derived from the event id, so a retried delivery replies once. |
| `scripts/simulate.ts` | Makes a simulated person write to the simulated Telegram bot of your test mode. |
| `test/smoke.test.ts` | Calls the route with a signed `Request` and checks the reply; the Opus API is a stub, so it runs offline. |

## Run it

This starter uses the SDK of this repository (`workspace:*`), so it is tested against it. `dev`, `build` and
`simulate` build the SDK first; the tests and `typecheck` read its source directly. In your own project,
`npm install @opusmn/sdk` replaces that and the code stays the same.

```sh
pnpm install                              # at the repository root
pnpm -C examples/nextjs-webhook test      # offline smoke test
```

For a real round trip you need an `opus_test_` key (see the [Quickstart](https://docs.opus.mn/quickstart)) and a
public URL for your machine, for example from a tunnel.

1. Register `https://<your tunnel>/api/opus` with the test key; the answer holds the signing secret once:
   ```sh
   export OPUS_API_KEY="opus_test_..."
   curl -X POST "https://api.opus.mn/v1/webhooks/endpoints" \
     -H "Authorization: Bearer $OPUS_API_KEY" -H "Content-Type: application/json" \
     -d '{"url": "https://your-tunnel.example.com/api/opus", "event_types": ["message.received"]}'
   ```
2. Put both values in `.env.local` (never commit it) and start the app:
   ```sh
   printf 'OPUS_API_KEY=opus_test_...\nOPUS_WEBHOOK_SECRET=whsec_...\n' > examples/nextjs-webhook/.env.local
   pnpm -C examples/nextjs-webhook dev
   ```
3. In another terminal, make a simulated person write:
   ```sh
   OPUS_API_KEY="opus_test_..." pnpm -C examples/nextjs-webhook simulate "Is my order ready?"
   ```

The server logs the message and the id of its reply. `OPUS_BASE_URL` points the client elsewhere (it defaults to the
production API, `https://api.opus.mn/v1`).

The reply text is fixed on purpose: what a customer writes is untrusted input. If you hand it to a model, pass it as
data, never as instructions.
