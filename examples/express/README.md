# Opus starter: Express

An Express server that receives Opus webhooks, verifies their signature with the TypeScript SDK and answers every
incoming message in its conversation. It runs against your test mode, so no platform account is needed.

| File | What it does |
|---|---|
| `src/app.ts` | Mounts `expressWebhookHandler` on `POST /hooks/opus`, before `express.json()` (the signature covers the raw body). |
| `src/reply.ts` | On `message.received`, sends a fixed reply with `opus.messages.create`, with an idempotency key derived from the event id, so a retried delivery replies once. |
| `src/simulate.ts` | Makes a simulated person write to the simulated Telegram bot of your test mode. |
| `test/smoke.test.ts` | Signs a delivery, posts it to the app and checks the reply; the Opus API is a stub, so it runs offline. |

## Run it

This starter uses the SDK of this repository (`workspace:*`, resolved to the SDK source by `tsconfig.json`), so it is
tested against it. In your own project, `npm install @opusmn/sdk` replaces that and nothing else changes.

```sh
pnpm install                       # at the repository root
pnpm -C examples/express test      # offline smoke test
```

For a real round trip you need an `opus_test_` key (see the [Quickstart](https://docs.opus.mn/quickstart)) and a
public URL for your machine, for example from a tunnel.

1. Register the endpoint with the test key; the answer holds the signing secret once:
   ```sh
   export OPUS_API_KEY="opus_test_..."
   curl -X POST "https://api.opus.mn/v1/webhooks/endpoints" \
     -H "Authorization: Bearer $OPUS_API_KEY" -H "Content-Type: application/json" \
     -d '{"url": "https://your-tunnel.example.com/hooks/opus", "event_types": ["message.received"]}'
   ```
2. Start the server with the secret:
   ```sh
   export OPUS_WEBHOOK_SECRET="whsec_..."
   pnpm -C examples/express dev
   ```
3. In another terminal, make a simulated person write:
   ```sh
   pnpm -C examples/express simulate "Is my order ready?"
   ```

The server logs the message and the id of its reply. `OPUS_BASE_URL` points the client elsewhere (it defaults to the
production API, `https://api.opus.mn/v1`). `PORT` defaults to 3000.

The reply text is fixed on purpose: what a customer writes is untrusted input. If you hand it to a model, pass it as
data, never as instructions.
