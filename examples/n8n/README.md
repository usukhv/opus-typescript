# Opus starter: inbound agent in n8n

`inbound-agent.workflow.json` is an n8n workflow that does what the code starters do: on each `message.received` it
verifies the signature, reads the conversation's context, asks a model (any OpenAI-compatible chat completions API,
by function calling) and replies, stores a draft, or hands the conversation to a person. Written for n8n 2.x (node
versions of n8n 2.45.7).

```
Opus webhook -> Verify signature -> Verified? -- no  --> Reject (400)
                                             \-- yes --> Accept (204) -> message.received? -> Get context
   -> Build prompt -> Answer? -> Ask the model (3 tries) -> Decide -> Reply? -- yes --> Send reply  (POST /v1/messages)
                                                                            \-- no  --> Hand off    (POST .../handoff)
```

The delivery is answered (204) as soon as it verifies, so a slow model does not hold Opus's request; a run that
fails afterwards shows in n8n's executions. Every write carries an idempotency key derived from the event id, so a
delivery Opus repeats acts once.

## Import and set up

1. In n8n, **Import from file** and pick `inbound-agent.workflow.json`.
2. Create two credentials of type **Header Auth** and select them in the HTTP Request nodes:
   - `Opus API key` on `Get context`, `Send reply` and `Hand off`: name `Authorization`, value `Bearer opus_test_...`
     (an agent key of your test mode to start).
   - `LLM API key` on `Ask the model`: name `Authorization`, value `Bearer <your model API key>`. Change the node's
     URL for a provider other than OpenAI (for Gemini, `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`).
3. In `Build prompt`, set `MODEL` (a model that supports function calling), and `MODE = 'suggest'` to store drafts.
4. The `Verify signature` Code node needs, in n8n's environment: `NODE_FUNCTION_ALLOW_BUILTIN=crypto`,
   `OPUS_WEBHOOK_SECRET=whsec_...` (several separated by commas while a rotated secret overlaps) and
   `N8N_BLOCK_ENV_ACCESS_IN_NODE=false` (n8n 2 blocks `$env` by default). With external task runners set the first
   two for the runner too. On n8n Cloud, where the environment is not yours, paste the secret into the node instead
   of reading `$env`, and keep the workflow private.
5. Activate the workflow and register its production URL (`.../webhook/opus-inbound-agent`) as an Opus webhook
   endpoint for `message.received`; the answer holds the `whsec_` secret once.

The URLs point at the API (`https://api.opus.mn/v1`); an `opus_test_` key keeps it in test mode.

## Files

| File | What |
|---|---|
| `inbound-agent.workflow.json` | The workflow to import; written by `scripts/build.mjs`, do not edit by hand |
| `code/*.js` | The bodies of the three Code nodes (`Verify signature`, `Build prompt`, `Decide`) |
| `scripts/build.mjs` | The node layout; `pnpm -C examples/n8n build` writes the workflow |
| `test/workflow.test.ts` | Checks the workflow is fresh, connected, secret-free and on the expected node versions, and runs the Code nodes on the shared fixtures (`examples/testdata`); offline: `pnpm -C examples/n8n test` |
