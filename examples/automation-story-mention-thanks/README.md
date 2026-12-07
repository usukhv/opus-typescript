# Opus starter: thank people for story mentions (TypeScript)

When someone mentions your Instagram account in their story, a rule thanks them in the DM and tags their contact;
a small webhook server covers the cases the rule does not: no rule (or a disabled one), and a rule reply that
failed. It runs against your test mode and the simulator, so no platform account is needed.

```
story mention --> message.received {entry_point.type: story_mention}
   |
   +--(rule, on the server)--> reply (thank-you) + tag story_mention     once per conversation a day
   |        \--> automation.action_failed (reply) --> webhook: a short plain thank-you instead
   |
   +--(webhook, no enabled rule)--> GET context --> POST /v1/messages (thank-you) + POST /v1/contacts/{id}/tags
```

| File | What it does |
|---|---|
| `src/rule.ts` | `storyMentionRule`: the C7 rule (`on: message.received`, `match: {entry_point_type: story_mention, channel: instagram}`, `reply` and `tag`, `cooldown_seconds` one day). `setUpRule`: creates the rule **disabled**, dry-runs it on a sample story mention (`POST /v1/automations/{id}/test`) and enables it only when every action would run. `THANKS_EN` and `THANKS_MN` (Mongolian) are the default texts. |
| `src/handler.ts` | `handleEvent`: on a story mention, stays out while the rule (`STORY_RULE_ID`) is enabled; otherwise reads the context (stays out when a person has the conversation or no text can be sent), thanks the person (`thanks-<event id>`) and tags their contact. On `automation.action_failed` of the rule's `reply` sends a short plain thank-you (`thanks-fallback-<run id>`), unless the reason would stop it too. |
| `src/app.ts`, `src/server.ts` | `POST /hooks/opus` on a plain `node:http` listener with the SDK's webhook handler. |
| `src/create-rule.ts`, `src/simulate.ts` | Create the rule; play a person who mentions the test Instagram account in a story. |
| `test/smoke.test.ts` | Offline: the Opus API stubbed, each path checked (setup, rule enabled, no rule, person has it, fallback, bad signature, simulate). |

## What the server holds the rule to

These are enforced by the API, whatever this code does:

- **Cooldown.** A message rule runs once per conversation within `limits.cooldown_seconds` (one day here), so a
  person who mentions the account in five stories is thanked once that day.
- **24 hour window.** A story mention is a message from the person, so the window is open when it arrives; a rule
  `reply` never sends outside it, and never with `human_agent` (the fallback here does not either).
- **Handoff and kill switch.** No rule runs in a conversation a person took, while the organization's agents are
  paused, or past 10 automated messages to a conversation in an hour.
- **Bot disclosure** is the merchant's choice: `PUT /v1/accounts/{id}/automation-settings` with
  `{"disclosure": {"enabled": true, "text": "..."}}` makes the first automated message to each person carry the text,
  the rule's thank-you included.
- **Story mentions** arrive only on Instagram, as messages without text (the story is in `entry_point.story` and
  in an attachment of type `story_mention`).

A failed action is reported by `automation.action_failed`; a skipped one (`outside_window`, `handed_off`, ...) by
`automation.action_skipped`, which the starter does not subscribe to: a fallback would meet the same limit, so it sends none.

## Keys and scopes

| Who | Scopes | Preset |
|---|---|---|
| `create-rule` | `automations:write`, `automations:read` (the dry run), `accounts:read` | `marketer` has them |
| The server | `automations:read` (is the rule enabled), `inbox:read`, `inbox:send`, `contacts:write` (the tag) | none has all four |
| `simulate` (test mode only) | `inbox:write`, `accounts:read` | |

## Run it

```sh
pnpm install                                               # at the repository root
pnpm -C examples/automation-story-mention-thanks test      # offline smoke test
```

For a real round trip in test mode you need an `opus_test_` key (see the
[Quickstart](https://docs.opus.mn/quickstart)) and a public URL for your machine (a tunnel).

1. Create the rule (dry run first; it stays disabled if the dry run says it would not run). `THANKS_LANG=mn` uses
   the Mongolian thank-you, `THANKS_TEXT` your own:
   ```sh
   export OPUS_API_KEY="opus_test_..."
   pnpm -C examples/automation-story-mention-thanks create-rule
   ```
2. Register the endpoint; the answer holds the signing secret once:
   ```sh
   curl -X POST "https://api.opus.mn/v1/webhooks/endpoints" \
     -H "Authorization: Bearer $OPUS_API_KEY" -H "Content-Type: application/json" \
     -d '{"url": "https://your-tunnel.example.com/hooks/opus",
          "event_types": ["message.received", "automation.action_failed"]}'
   ```
3. Start the server with the rule's id (leave `STORY_RULE_ID` out to let the server thank people itself):
   ```sh
   export OPUS_WEBHOOK_SECRET="whsec_..." STORY_RULE_ID="aut_..."
   pnpm -C examples/automation-story-mention-thanks dev
   ```
4. In another terminal, mention the test Instagram account in a simulated story:
   ```sh
   pnpm -C examples/automation-story-mention-thanks simulate
   ```

`GET /v1/automations/{id}/runs` shows each run and what each action did; a second mention the same day shows as
`skipped` with `cooldown`.

## Use it in production

- Keep one of the two paths: the rule (no server needed for the thank-you itself) or the server (when the
  thank-you needs your own data, such as a coupon code). The server checks the rule's status on every story mention;
  cache it if your volume is high.
- The dry run of a sample that names only the account cannot predict the `reply` (there is no conversation yet:
  `no_conversation`); the starter accepts that skip. Pass a conversation of the account (`setUpRule(..., {conversationId})`)
  for a full prediction.
