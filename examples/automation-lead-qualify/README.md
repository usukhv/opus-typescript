# Opus starter: lead qualification

A keyword (`бүртгүүлэх`, `signup`, `lead`) or a link with `ref=lead` starts four questions; each answer goes to a
contact field, the contact gets a `hot_lead` or `nurture` tag, and a person takes the conversation with a summary.
The example business writes in Mongolian, so the questions are Cyrillic (with English twins in the code). The
flow keeps its state in the contact's fields, so the server keeps nothing. It runs against your test mode and the
simulator, so no platform account is needed.

```
message "Бүртгүүлэх" or m.me/...?ref=lead --(rule, on the server)--> tag lead, set_field lead_source --> automation.matched
                                                                                                            |
   webhook: ask the name, lead_stage = name  <---------------------------------------------------------------+
message.received --> answer -> its field, lead_stage = next -> next question (quick replies)
   ... after the last answer: tags lead + hot_lead | nurture, a closing message, handoff with the summary
```

| Question (contact field) | Answers |
|---|---|
| `lead_name` (string) | Сайн байна уу! Таны нэрийг хэн гэдэг вэ? Free text. |
| `lead_interest` (enum) | Ямар үйлчилгээ сонирхож байна вэ? `web` (Вэб сайт), `chatbot` (Чатбот), `marketing` (Маркетинг) |
| `lead_budget` (enum) | Төсөв тань хэр зэрэг вэ? `lt_1m` (1 саяас доош), `1m_5m` (1-5 сая), `gt_5m` (5 саяас дээш) |
| `lead_timeline` (enum) | Хэзээ эхлэхээр төлөвлөж байна вэ? `this_month` (Энэ сард), `this_quarter` (3 сарын дотор), `later` (Дараа) |

A lead is hot when the budget is at least a million and the start is within three months.

| File | What it does |
|---|---|
| `src/questions.ts` | The questions, their fields and options, `normalize` (as Opus compares keywords: marks dropped, lower case, ө and ү as о and у), `parseAnswer` (a quick reply payload `<field>:<value>`, else the option's number, title or a synonym), the score and the handoff summary. |
| `src/setup.ts`, `src/create-rules.ts` | Creates the missing contact fields, then the two C7 rules **disabled**, dry-runs each (`POST /v1/automations/{id}/test`) and enables it only when every action would run; prints the link to share (`GET /v1/accounts/{id}/link?ref=lead`, `?format=svg` for a QR code). |
| `src/handler.ts` | On `automation.matched` of a starter rule asks the first question; on `message.received` from a contact in the flow stores the answer and asks the next, asks again once with a hint when it cannot read an answer (then hands off), and finishes with tags, a closing message and a handoff. |
| `src/sms.ts` | `smsSegments` (GSM-7 or UCS-2, as operators bill) and `renderForSms` (options as numbered lines). |
| `src/app.ts`, `src/server.ts` | `POST /hooks/opus` on a plain `node:http` listener; the server finds the starter's rules by `metadata.starter` when it starts. |
| `src/simulate.ts` | Plays the person on the test Facebook Page: `start`, `link`, `answer`, `tap`. |
| `test/smoke.test.ts` | Offline: the Opus API stubbed with one contact whose fields and tags the starter changes. |

## How it stays correct

- **The trigger message is never an answer.** The run sets `lead_last_message` to the message that triggered it,
  and a message with that id is skipped, whether it arrives before its run (no stage yet) or after. A retried
  delivery of an answer is skipped the same way.
- **Retries are safe.** Every send carries an idempotency key of the run or message (`ask-<id>`, `close-<id>`,
  `handoff-<id>`), and the fields are written last, so a delivery that failed half way is repeated without a
  second question.
- **A person's conversation is left alone**: before each send the starter reads the context and stays out when
  `handoff.state` is `human` or no text can be sent. `conversation_handed_off`, `agents_paused`,
  `conversation_cap_exceeded` and `outside_window` end the delivery.
- **Rules run inside the server's limits**: one run per conversation within the cooldown (an hour), never during a
  handoff or the kill switch, never on what the account wrote.

## SMS and Cyrillic

Mongolian text is Cyrillic, which SMS sends as UCS-2: **70 characters in one segment, 67 per segment** once a
message takes several (Latin text in the GSM-7 alphabet gets 160 and 153). Every question here, with its options
as numbered lines, and the closing message fit one UCS-2 segment; the test checks it. On a channel without
tappable quick replies (SMS, and Telegram, whose button taps do not come back as messages yet) the starter sends
that numbered form, and `parseAnswer` reads the digit. The API counts segments server side with
`POST /v1/sms/estimate` (the `estimate_sms` tool). Rules have no SMS trigger yet (inbound SMS does not reach rules; the gateway reads
only STOP and START), so today the flow starts on Messenger, Instagram, WhatsApp or Telegram.

## Keys and scopes

| Who | Scopes |
|---|---|
| `create-rules` | `contacts:write` (the fields; `inbox:write` includes it), `automations:write`, `automations:read` (the dry run), `accounts:read` (the link) |
| The server | `inbox:read`, `inbox:send`, `contacts:write` (via `inbox:write`), `automations:read` (finds its rules) |
| `simulate` (test mode only) | `inbox:write`, `accounts:read` |

The `responder` preset covers the server (it holds `contacts:write` and `automations:read` since 2026-11-16); for
`create-rules` use `marketer`.

## Run it

```sh
pnpm install                                       # at the repository root
pnpm -C examples/automation-lead-qualify test      # offline smoke test
```

For a real round trip in test mode you need an `opus_test_` key (see the
[Quickstart](https://docs.opus.mn/quickstart)) and a public URL for your machine (a tunnel). No model.

1. Create the fields and the rules (dry run first):
   ```sh
   export OPUS_API_KEY="opus_test_..."
   pnpm -C examples/automation-lead-qualify create-rules
   ```
2. Register the endpoint; the answer holds the signing secret once:
   ```sh
   curl -X POST "https://api.opus.mn/v1/webhooks/endpoints" \
     -H "Authorization: Bearer $OPUS_API_KEY" -H "Content-Type: application/json" \
     -d '{"url": "https://your-tunnel.example.com/hooks/opus", "event_types": ["automation.matched", "message.received"]}'
   ```
3. Start the server: `OPUS_WEBHOOK_SECRET="whsec_..." pnpm -C examples/automation-lead-qualify dev`
4. In another terminal, play the person:
   ```sh
   pnpm -C examples/automation-lead-qualify simulate start                 # writes "Бүртгүүлэх"
   pnpm -C examples/automation-lead-qualify simulate answer "Бат"
   pnpm -C examples/automation-lead-qualify simulate tap lead_interest:chatbot "Чатбот"
   pnpm -C examples/automation-lead-qualify simulate answer "5 саяас дээш"
   pnpm -C examples/automation-lead-qualify simulate answer 2
   ```
   `simulate link` starts the flow through the link instead.

`GET /v1/contacts?tag=hot_lead` lists the hot leads; `GET /v1/contacts?field.lead_budget=gt_5m` filters by an
answer, and a segment (`POST /v1/segments`) keeps such a filter.

## Use it in production

- Change the questions in `src/questions.ts`; a new enum option needs `PATCH /v1/contact_fields/{id}` with
  `add_options` (options are never removed).
- The last step tags, sends the closing message and hands off before it writes `lead_stage: done`. If that write
  fails, the retried delivery finds the conversation handed off and stays out, so the stage stays at `timeline`
  until a person resumes the conversation; the tags and the summary are already there.
- Restart the server after you add or remove rules: it reads their ids at start.
