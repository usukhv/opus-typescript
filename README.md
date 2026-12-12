# Opus TypeScript SDK

The official TypeScript and JavaScript client for the [Opus API](https://docs.opus.mn), the messaging and social
media API for developers and AI agents: messaging on WhatsApp, Messenger, Instagram, Telegram and SMS, publishing to
Facebook, Instagram and Threads, comments, leads, ads and insights, with signed webhooks.

- Typed requests and responses, generated from the Opus OpenAPI document.
- Retries with backoff, automatic idempotency keys, cursor pagination, typed errors with fix hints.
- A webhook toolkit: signature verification (both schemes, secret rotation), typed events, and ready-made
  receivers for Next.js and Express.
- Zero runtime dependencies: runs on Node.js 20+, Bun, Deno, Cloudflare Workers, Vercel Edge and other runtimes
  with `fetch` and Web Crypto.

> **Status: preview (0.x).** The SDK's own interface may still change in a minor release (see
> [Versioning](#versioning)). It covers the platform core of the API
> (the calling key, workspaces, API keys, webhooks, the event log, the audit log, the request log, usage and
> analytics) and the domain
> resources: accounts, connect sessions, conversations, messages, posts, comments, SMS and the Meta resources
> (leads, ads, insights, Threads, WhatsApp, conversions). Anything newer than the SDK is reachable with
> [`opus.request()`](#operations-not-covered-yet).

## Install

```sh
npm install @opusmn/sdk
```

Each version on npm is built and published by the release workflow of the SDK's public repository, with npm
provenance tying it to its source commit (`npm audit signatures` checks it).

## Quickstart

Create a key in the dashboard and keep it on your server:

```sh
export OPUS_API_KEY=opus_live_...
```

```ts
import Opus from "@opusmn/sdk";

const opus = new Opus(); // reads OPUS_API_KEY

const me = await opus.me.retrieve();
console.log(me.organization.name, me.key.scopes);

const workspace = await opus.workspaces.create({ external_id: "customer-42", name: "Blue Sky Cafe" });

for await (const key of opus.apiKeys.list()) {
  console.log(key.id, key.status);
}
```

CommonJS works too: `const { Opus } = require("@opusmn/sdk");`.

## Configuration

```ts
const opus = new Opus({
  apiKey: process.env.OPUS_API_KEY, // the default
  timeout: 30_000, // ms per attempt, default 60000
  maxRetries: 3, // default 2
});
```

| Option | Default | Notes |
|---|---|---|
| `apiKey` | `OPUS_API_KEY` | Sent as `Authorization: Bearer <key>`. |
| `baseURL` | `OPUS_BASE_URL`, then the environment's URL | Include `/v1`. Wins over `environment`. |
| `environment` | `"production"` | `"production"`: `https://api.opus.mn/v1` (the only one; `base_url`/`baseURL` for anything else). |
| `version` | the SDK's API version | The `Opus-Version` header. See [Versioning](#versioning). |
| `timeout` | `60000` | Milliseconds per attempt; a timed-out attempt is retried. |
| `maxRetries` | `2` | Retries after the first attempt. `0` turns retries off. |
| `fetch` | `globalThis.fetch` | Any fetch implementation, for tests or proxies. |
| `defaultHeaders` | none | Headers added to every request. |
| `webhookSecret` | `OPUS_WEBHOOK_SECRET` | Default secret for `opus.webhooks.unwrap()`; an array (or comma-separated in the variable) while a rotated secret overlaps. |
| `dangerouslyAllowBrowser` | `false` | The client refuses to run in a browser, where a key would be public. |

Every method takes request options as its last argument, overriding the client for that call:
`{ timeout, maxRetries, idempotencyKey, headers, signal }`.

```ts
const controller = new AbortController();
await opus.apiKeys.list({ limit: 10 }, { timeout: 5_000, signal: controller.signal });
```

## Resources

| Namespace | Methods | API |
|---|---|---|
| `opus.me` | `retrieve()` | `GET /v1/me` |
| `opus.workspaces` | `create(params)`, `retrieve(id)`, `list(params?)` | `/v1/workspaces` |
| `opus.apiKeys` | `create(params)` (`preset` or `scopes`), `list(params?)`, `presets()`, `revoke(id)` | `/v1/api-keys` |
| `opus.webhooks.endpoints` | `create(params)`, `list(params?)`, `update(id, params)`, `rotateSecret(id, params?)`, `stats(id, params?)`, `disable(id)`, `enable(id)` | `/v1/webhooks/endpoints` |
| `opus.webhooks.deliveries` | `list(params?)`, `redeliver(id)` | `/v1/webhooks/deliveries` |
| `opus.webhooks` | `sendTestEvent()`, `unwrap(...)`, `verify(...)` | `POST /v1/webhooks/test`, signatures |
| `opus.events` | `list(params?)`, `retrieve(id)` | `/v1/events` |
| `opus.audit` | `list(params?)` | `GET /v1/audit` |
| `opus.requests` | `list(params?)`, `retrieve(id)` | `/v1/requests` |
| `opus.usage` | `retrieve(params?)` | `GET /v1/usage` |
| `opus.analytics` | `summary(params?)`, `requests(params?)`, `messages(params?)`, `webhooks(params?)`, `automations(params?)`, `broadcasts(params?)`, `protocols(params?)` | `/v1/analytics/...` |
| `opus.protocols` | `list(params?)`, `update(protocol, params)` | `/v1/protocols` |
| `opus.connections` | `list(params?)` | `/v1/connections` |
| `opus.widgets` | `create(params)`, `list(params?)`, `retrieve(id)`, `update(id, params)`, `delete(id)` | `/v1/widgets` |
| `opus.email` | `createInbox(params)`, `createDomain(params)`, `listDomains(params?)`, `retrieveDomain(id)`, `verifyDomain(id)`, `deleteDomain(id)` | `/v1/email/domains`, `POST /v1/accounts/email` |
| `opus.accounts` | `list(params?)`, `retrieve(id)`, `link(id, params?)` (deep link with a ref), `update(id, params)`, `disconnect(id)`, `connectTelegram(params)`, `retrieveAutomationSettings(id)`, `updateAutomationSettings(id, params)` | `/v1/accounts`, `/v1/accounts/{id}/automation-settings` |
| `opus.automations` | `create(params)`, `list(params?)`, `retrieve(id)`, `update(id, params)`, `delete(id)`, `enable(id)`, `disable(id)`, `test(id, params)` (dry run), `listRuns(id, params?)`, `stats(id, params?)`, `listVersions(id, params?)` | `/v1/automations` |
| `opus.broadcasts` | `create(params)`, `dryRun(params)`, `list(params?)`, `retrieve(id)`, `listRecipients(id, params?)`, `cancel(id)`, `approve(id)` | `/v1/broadcasts` |
| `opus.approvals` | `list(params?)`, `retrieve(id)`, `approve(id, params?)`, `reject(id, params?)` | `/v1/approvals` |
| `opus.notificationRoutes` | `create(params)`, `list(params?)`, `retrieve(id)`, `update(id, params)`, `delete(id)` | `/v1/notification_routes` |
| `opus.team` | `members.list(params?)`, `channels.create/list/retrieve/update`, `channels.listMembers(id)`, `channels.addMember(id, params)`, `channels.removeMember(id, member)`, `messages.create(channelId, params)`, `messages.list(channelId, params?)`, `channels.markRead(id, params?)`, `messages.retrieve/update/delete`, `messages.listReplies(id, params?)`, `messages.choose(id, params)`, `messages.addReaction(id, params)`, `messages.removeReaction(id, name)`, `mentions.list(params?)`, `digestSubscriptions.create/list/retrieve/update/delete` | `/v1/team/...` |
| `opus.tasks` | `create(params)`, `list(params?)`, `retrieve(id)`, `update(id, params)`, `delete(id)`, `merge(id, params)`, `listComments(id, params?)`, `addComment(id, params)`, `listActivity(id, params?)` | `/v1/tasks` |
| `opus.taskStates` | `list(params?)`, `create(params)`, `update(id, params)`, `delete(id)` | `/v1/task_states` |
| `opus.connect.sessions` | `create(params)`, `retrieve(id)` | `/v1/connect/sessions` |
| `opus.ebarimt` | `createMerchant(params)`, `listMerchants(params?)`, `retrieveMerchant(id)`, `createMerchantVerification(id, params?)` (DAN), `taxpayer(regNo)`, `issueReceipt(params)`, `listReceipts(params?)`, `retrieveReceipt(id)`, `voidReceipt(id)`, `cancelVoidRequest(id)` | `/v1/ebarimt/...` |
| `opus.ai` | `listModels()`, `createChatCompletion(params)` (answers whole; stream with the OpenAI SDK), `createEmbeddings(params)`, `providerKeys.create/list/retrieve/update/delete`, `tokenCaps.list/retrieve/set`, `agents.create/list/retrieve/update/delete/listRuns`, `agentRuns.retrieve` (hosted agents), `agents.createSchedule/listSchedules`, `agentSchedules.retrieve/update/delete`, `agents.listSuggestions`, `agentSuggestions.retrieve/accept/dismiss`, `agents.employ(id, params)`, `memories.create/list/retrieve/update/delete/decide` | `/v1/ai/...` |
| `opus.knowledge` | `bases.create/list/retrieve/update/delete`, `bases.search(id, params)`, `documents.create(baseId, params)`, `documents.list/retrieve/reindex/delete` | `/v1/knowledge/...` |
| `opus.conversations` | `list(params?)`, `retrieve(id)`, `markRead(id)` | `/v1/conversations` |
| `opus.contacts` | `list(params?)`, `retrieve(id)`, `update(id, params)`, `delete(id)`, `addTags(id, params)`, `removeTag(id, tag)`, `bulkTag(params)`, `listSubscriptions(id)`, `setSubscriptions(id, params)`, `listNotes(id, params?)`, `createNote(id, params)`, `deleteNote(id, noteId)`, `imports.create/retrieve` | `/v1/contacts` |
| `opus.messages` | `create(params)`, `send(conversationId, params)`, `retrieve(id)`, `list(conversationId, params?)`, `waitFor(id, wait?)`, `sendAndWait(conversationId, params, wait?)` | `POST /v1/messages`, `/v1/conversations/{id}/messages`, `/v1/messages/{id}` |
| `opus.testHelpers` | `simulateMessage(params)`, `simulateComment(params)`, `simulateLead(params)`, `disconnectAccount(id)`, `reconnectAccount(id)` (an `opus_test_` key only) | `/v1/test_helpers/...` |
| `opus.sandbox` | `claim(params)` | `POST /v1/sandbox/claim` |
| `opus.posts` | `create(params)`, `retrieve(id)`, `list(params?)`, `update(id, params)`, `delete(id)`, `waitFor(id, wait?)` | `/v1/posts` |
| `opus.comments` | `list(params?)`, `retrieve(id)`, `reply(id, params)`, `privateReply(id, params)`, `hide(id)`, `unhide(id)`, `delete(id)` | `/v1/comments` |
| `opus.sms.messages` | `send(params)`, `retrieve(id)`, `list(params?)`, `waitFor(id, wait?)`, `sendAndWait(params, wait?)` | `/v1/sms/messages` |
| `opus.sms` | `estimate(params)`, `senders.list()`, `optOuts.add(params)`, `optOuts.list(params?)`, `optOuts.remove(id)` | `/v1/sms/estimate`, `/v1/sms/senders`, `/v1/sms/opt-outs` |
| `opus.meta.leads` | `list(params?)`, `forms.list(accountId, params?)`, `forms.create(accountId, params)`, `forms.listLeads(accountId, formId, params?)` | `/v1/leads`, `/v1/accounts/{id}/lead-forms` |
| `opus.meta.ads` | `campaigns.list/create`, `adSets.list/create`, `ads.list/create` (each `(accountId, params)`), `updateObject(accountId, objectId, params)`, `insights(accountId, params?)` | `/v1/accounts/{id}/ads/...` |
| `opus.meta.insights` | `account(accountId, params?)`, `post(postId, params?)`, `platformPost(accountId, platformPostId, params?)`, `listPlatformPosts(accountId, params?)` | `/v1/accounts/{id}/insights`, `/v1/posts/{id}/insights`, `/v1/accounts/{id}/platform-posts` |
| `opus.meta.threads` | `listReplies(accountId, mediaId, params?)`, `listMentions(accountId, params?)`, `createReply(accountId, mediaId, params)`, `hideReply(accountId, replyId)`, `unhideReply(accountId, replyId)` | `/v1/accounts/{id}/threads/...` |
| `opus.meta.whatsapp` | `retrievePhone(accountId)`, `templates.list(accountId, params?)`, `templates.create(accountId, params)`, `startConversation(accountId, params)` | `/v1/accounts/{id}/whatsapp/...` |
| `opus.meta.conversions` | `send(conversationId, params)` | `POST /v1/conversations/{id}/events` |

Parameters and fields use the API's own names (`external_id`, `has_more`), so the
[API reference](https://docs.opus.mn) applies as written. Types are exported by name:
`import type { ApiKey, Workspace, WebhookEndpoint, Message, Post } from "@opusmn/sdk"`.

### Events and analytics

The event log holds the same events webhooks deliver, in order. Its last page still carries a cursor: iteration
stops there, and passing that cursor later returns only newer events.

```ts
let page = await opus.events.list({ type: "message.received" });
for await (const event of page) console.log(event.id, event.type);
while (page.hasNextPage()) page = await page.nextPage();
const resumeFrom = page.nextCursor; // store it; opus.events.list({ type: "message.received", cursor: resumeFrom }) later
```

Analytics are hourly and daily rollups of your own traffic, each answered in one page:

```ts
const summary = await opus.analytics.summary({ since: "2026-11-01", until: "2026-11-13", granularity: "day" });
console.log(summary.requests.requests, summary.requests.latency_ms.p95, summary.requests.top_errors);

const perKey = await opus.analytics.requests({ group_by: "api_key" });
const errors = await opus.analytics.requests({ group_by: "error_code" });
const endpoints = await opus.analytics.webhooks({ since: "2026-11-07", granularity: "day" });
const telegram = await opus.analytics.messages({ channel: "telegram", granularity: "hour" });
const rules = await opus.analytics.automations({ group_by: "automation", granularity: "day" });
const sends = await opus.analytics.broadcasts({ group_by: "broadcast", granularity: "day" });
const deliveries = await opus.webhooks.endpoints.stats("we_...", { granularity: "day" });
```

### Accounts and connecting

```ts
// Send your customer to a hosted connect flow, then list what they connected.
const session = await opus.connect.sessions.create({
  workspace_id: workspace.id,
  providers: ["facebook", "instagram"],
  redirect_url: "https://example.com/connected",
});

for await (const account of opus.accounts.list({ workspace_id: workspace.id, status: "active" })) {
  console.log(account.id, account.status);
}

// A Telegram bot connects with its BotFather token, without the hosted flow.
const bot = await opus.accounts.connectTelegram({ workspace_id: workspace.id, bot_token: process.env.BOT_TOKEN! });
```

### Conversations and messages

```ts
for await (const conversation of opus.conversations.list({ account_id: bot.id })) {
  for await (const message of opus.messages.list(conversation.id, { limit: 50 })) {
    console.log(message.direction, message.text);
  }
}

const queued = await opus.messages.send("conv_...", { text: "Your order is ready." });
console.log(queued.id, queued.status); // "queued": see "Asynchronous operations"
```

### Team chat, tasks and agent schedules

The people and hosted agents of a workspace talk in channels, threads and direct messages, and share a task board.
Mentions are written in the text as `<@usr_...>` and `<@agt_...>`. No `team_message.*` event carries the text: read
the message when one arrives.

```ts
const { data: members } = await opus.team.members.list({ workspace_id: "ws_..." });
const channel = await opus.team.channels.create({ workspace_id: "ws_...", kind: "public", name: "support" });
const root = await opus.team.messages.create(channel.id, { text: "<@agt_...> can you check order 1042?" });
for await (const reply of opus.team.messages.listReplies(root.id)) console.log(reply.author, reply.text);

const task = await opus.tasks.create({ workspace_id: "ws_...", title: "Refund order 1042", assignee: "agt_..." });
await opus.tasks.addComment(task.id, { text: "<@usr_...> refunded." });
await opus.tasks.update(task.id, { state_category: "done" }); // a done or canceled state closes it

// A hosted agent with a `schedule` trigger runs on each cron slot for its target contacts.
await opus.ai.agents.createSchedule("agt_...", {
  cron: "0 9 * * 1",
  timezone: "Asia/Ulaanbaatar",
  target: { type: "segment", segment_id: "seg_..." },
  prompt: "Remind them of their open order.",
});
```

### Posts and comments

```ts
const group = await opus.posts.create({ account_ids: ["acct_..."], text: "We open at 9 tomorrow." });
const published = await opus.posts.waitFor(group.posts[0]!.id);

for await (const comment of opus.comments.list({ account_id: "acct_..." })) {
  if (!comment.from_self) await opus.comments.reply(comment.id, { text: "Thank you!" });
}
```

### SMS

```ts
const estimate = await opus.sms.estimate({ to: "+97699112233", text: "Your code is 4821" });
const sms = await opus.sms.messages.send({ to: "+97699112233", text: "Your code is 4821", category: "otp" });
await opus.sms.optOuts.add({ phone: "+97699112233" });
```

### e-barimt

Mongolian tax receipts for an `active` seller of the organization (a key granted `ebarimt:write` by name). Use one
idempotency key per sale and repeat it on a retry: a key never issues a second receipt, and a receipt whose outcome is
`unknown` is settled only by repeating the same key, never a new one. The `lottery` and `qr_data` of a person's receipt
come only in the answer that issued it: show them to the buyer and never store them.

```ts
const receipt = await opus.ebarimt.issueReceipt(
  { merchant_id: "emr_...", amount: 180000, name: "Guitar group lesson" },
  { idempotencyKey: "order-1042" },
);
if (receipt.status === "unknown") {
  // e-barimt got it, the answer was lost: ask again later with the same key.
} else {
  showToBuyer(receipt.lottery, receipt.qr_data);
}

// A person's key voids; an agent key only asks, and a person approves or declines it.
const asked = await opus.ebarimt.voidReceipt(receipt.id);
if (asked.void_request?.status === "pending_approval") await opus.ebarimt.cancelVoidRequest(receipt.id);
```

### Meta resources

Leads, ads, insights, Threads, WhatsApp and conversions live under `opus.meta`. Most take the connected account's id
first:

```ts
for await (const lead of opus.meta.leads.list({ account_id: "acct_..." })) console.log(lead.id);

const campaign = await opus.meta.ads.campaigns.create("acct_...", { name: "Autumn" });
await opus.meta.ads.updateObject("acct_...", campaign.provider_id, { status: "paused" });

const metrics = await opus.meta.insights.account("acct_...", { metric: "reach,views", period: "day" });

await opus.meta.threads.createReply("acct_...", "17901234567890123", { text: "Thank you!" });

const started = await opus.meta.whatsapp.startConversation("acct_...", {
  to: "+97699112233",
  template: { name: "order_ready", language: "en" },
});

await opus.meta.conversions.linkDataset("acct_..."); // a WhatsApp number: its WhatsApp Business Account's dataset, once
await opus.meta.conversions.send(started.conversation.id, { event_name: "Purchase", value: 25000, currency: "MNT" });
```

## Asynchronous operations

Operations that act on a platform answer `202` with the resource before the work is done: `messages.send` and
`sms.messages.send` resolve with a message in `status: queued`, `posts.create` with a `post_group` of `scheduled`
posts, `meta.threads.createReply` with a `threads_reply_job`. The final state arrives through webhooks
(`message.sent`, `message.failed`, `post.published`, ...), which is the right way for servers. For scripts and
agents there are three ways to wait in line:

```ts
// 1. Ask the API to hold the request: up to 30 seconds. Still a 202; still "queued" if the time ran out.
const message = await opus.messages.send("conv_...", { text: "Hello", wait: 10 });

// 2. Send and wait: the server-side wait first, then polling GET /v1/messages/{id}.
const sent = await opus.messages.sendAndWait("conv_...", { text: "Hello" }, { timeout: 45_000 });
if (sent.status === "failed") console.log(sent.last_error?.code);

// 3. Wait for a resource you already have the id of.
const controller = new AbortController();
const later = await opus.messages.waitFor(message.id, { timeout: 120_000, signal: controller.signal });
```

`waitFor` exists on `opus.messages`, `opus.sms.messages` and `opus.posts`; `sendAndWait` on the first two. All take
the same options:

| Option | Default | Notes |
|---|---|---|
| `timeout` | `60000` | Milliseconds in total. When it runs out the helper throws `OpusWaitTimeoutError`, whose `resource` is the resource as last seen. Nothing failed: the work is still in progress. |
| `pollInterval` | `1000` | Milliseconds before the first poll; each later delay is half as long again, up to 5 seconds. |
| `signal` | none | Aborts the wait; the helper rejects with the signal's reason. |
| `until` | final statuses | Your own test of "done", for example `(m) => m.status === "delivered"`. |

A resource that ends as `failed` is **returned, not thrown**: check `status` and `last_error`. By default a message
is final at `sent`, `delivered`, `read` or `failed`; an SMS at `sent`, `delivered` or `failed`; a post at
`published`, `failed` or `deleted`. A status the SDK does not know keeps the wait going. A post or SMS scheduled for
later stays `scheduled` or `queued` until its time, so pick `timeout` accordingly. The send itself goes out once:
it carries an `Idempotency-Key`, and only the `GET` is repeated. Only `messages.send` takes the server-side `wait`;
a `threads_reply_job` has no wait helper yet: read it again with the reply job retrieve method.

## Errors

Every failure throws an `OpusError`. Responses with an error status throw a subclass named after the status, carrying
the API's problem details:

```ts
import Opus, { PermissionDeniedError, RateLimitError, OpusError } from "@opusmn/sdk";

try {
  await opus.apiKeys.create({ scopes: ["keys:write"] });
} catch (err) {
  if (err instanceof PermissionDeniedError && err.code === "insufficient_scope") {
    console.log(err.details?.required_scope, err.hint);
  } else if (err instanceof RateLimitError) {
    console.log(`retry in ${err.retryAfter} s`);
  } else if (err instanceof OpusError) {
    console.log(err.status, err.code, err.message, err.requestId, err.docUrl);
  }
  throw err;
}
```

| Member | Meaning |
|---|---|
| `status` | HTTP status; undefined when no response arrived |
| `code` | Stable machine code (`outside_window`, `insufficient_scope`, ...). Branch on this, never on the message |
| `errorType` | `invalid_request`, `authentication`, `permission`, `not_found`, `conflict`, `rate_limit`, `platform`, `api` |
| `requestId` | `X-Request-Id`; quote it to support |
| `retryable`, `retryAfter` | Whether repeating may succeed, and after how many seconds |
| `hint` | How to fix the request, written for people and AI agents |
| `details` | Machine-readable context of the code |
| `docUrl` | The code's documentation page |
| `field`, `headers`, `problem` | The field at fault, the response headers, the full error body |

| Class | When |
|---|---|
| `BadRequestError` | 400 |
| `AuthenticationError` | 401 |
| `PermissionDeniedError` | 403 |
| `NotFoundError` | 404 |
| `ConflictError` | 409 |
| `UnprocessableEntityError` | 422 |
| `RateLimitError` | 429 |
| `InternalServerError` | 5xx |
| `OpusAPIError` | Any other error status (the base of the classes above) |
| `OpusConnectionError` | No response: DNS, TCP, TLS, reset |
| `OpusTimeoutError` | No response within `timeout` (a kind of `OpusConnectionError`) |
| `OpusWaitTimeoutError` | A `waitFor` or `sendAndWait` helper ran out of time; `resource` holds the resource as last seen |
| `WebhookVerificationError` | A webhook did not verify |

Unknown codes and enum values are expected: the API adds them within a version, and the types accept any string.

## Retries

Failed requests are retried twice by default, with exponential backoff (0.5 s, 1 s, 2 s, ... up to 8 s, minus up to
25% jitter), on:

- connection errors and timeouts,
- `408`, `429`, `5xx`,
- `409 idempotency_in_progress`.

When the API says how long to wait (`retry_after` in the body or `Retry-After`), the SDK waits exactly that, up to 60
seconds. A longer wait, such as a daily cap that resets at midnight UTC, is not waited out: the `RateLimitError` is
thrown at once with its `retryAfter`.

A write is retried only when repeating cannot run it twice. Writes that take an `Idempotency-Key` are safe. Two
writes do not take one because their answer holds a secret, `apiKeys.create` and `webhooks.endpoints.create`; they
are retried only after a `429`, which means the API did not run them. The same holds for `accounts.connectTelegram`
and `connect.sessions.create`.

## Idempotency

Every write that the API deduplicates (`POST`, `PATCH` and `DELETE` operations that take `Idempotency-Key`) gets a
random key, and every retry of that call sends the same key, so a retry after a lost response cannot act twice.
Pass your own key to make a call safe to repeat across processes:

```ts
await opus.workspaces.create({ external_id: "customer-42", name: "Blue Sky Cafe" }, { idempotencyKey: "ws-customer-42" });
```

Within 24 hours, the same key with the same request replays the stored response (`idempotentReplayed` is true, see
below); the same key with a different request answers `422 idempotency_conflict`.

## Pagination

List methods return the first page, which you can iterate across every page:

```ts
for await (const delivery of opus.webhooks.deliveries.list({ status: "dead" })) {
  await opus.webhooks.deliveries.redeliver(delivery.id);
}
```

Or work page by page:

```ts
let page = await opus.audit.list({ limit: 100 });
console.log(page.data.length, page.hasMore, page.nextCursor);
while (page.hasNextPage()) {
  page = await page.nextPage();
}

for await (const p of (await opus.requests.list({ status: "5xx" })).iterPages()) {
  console.log(p.data.length);
}
```

Filters carry over to every page; cursors are opaque.

## Response headers

Await a call for its parsed body, or use `withResponse()` for the body together with the response:

```ts
const { data, response, requestId, rateLimit, idempotentReplayed, apiVersion } = await opus.workspaces
  .create({ external_id: "customer-42", name: "Blue Sky Cafe" })
  .withResponse();

console.log(requestId, rateLimit?.remaining, idempotentReplayed, response.status);
```

## Webhooks

Opus signs every delivery twice, and either signature is enough:

- `Opus-Signature: t=<unix seconds>,v1=<hex>`: an HMAC-SHA256 under the endpoint's secret (`whsec_...`) of
  `<t>.<raw body>`.
- [Standard Webhooks](https://www.standardwebhooks.com): `webhook-id`, `webhook-timestamp` and
  `webhook-signature: v1,<base64>`, so any Standard Webhooks library verifies an Opus delivery too.

`unwrap` checks the signature in constant time and that its timestamp is within 5 minutes (`toleranceSeconds`), and
returns the event. Always pass the **raw** body: a parsed and re-serialised body does not verify.

```ts
import Opus, { WebhookVerificationError } from "@opusmn/sdk";

const opus = new Opus(); // the secret comes from OPUS_WEBHOOK_SECRET

try {
  const event = await opus.webhooks.unwrap(rawBody, headers);
} catch (err) {
  if (err instanceof WebhookVerificationError) {
    // answer 400
  }
}
```

A receiver that never calls the API needs no key: `unwrapWebhook(rawBody, headers, secret)` and
`verifyWebhook(rawBody, headers, secret)` are standalone functions.

### Typed events

The event is a union discriminated by `type`, generated from the API description: in each branch `event.data` has
the shape of that event, and `data.object` is the resource it is about.

```ts
import type { EventOf, WebhookEvent } from "@opusmn/sdk";

function handle(event: WebhookEvent) {
  switch (event.type) {
    case "message.received":
      console.log(event.data.object.text, event.data.conversation.id); // a Message and its Conversation
      break;
    case "account.needs_reconnect":
      console.log(event.data.object.id, event.data.reason); // an Account
      break;
    case "sms.message.delivered":
      console.log(event.data.object.id); // an SmsMessage
      break;
    default:
      break; // ignore the rest
  }
}

function onMessage(event: EventOf<"message.received">) {}
```

The API may add event types within a version. `unwrap` returns such an event as it came instead of rejecting it;
it lands in your `default` branch, so keep one that ignores what it does not know. `EVENT_TYPES` lists the types
this SDK version knows and `isKnownEventType(type)` tests one.

### Rotating a secret

`opus.webhooks.endpoints.rotateSecret(id, { overlap_seconds })` returns the new secret once; until the overlap
ends (one day by default) Opus signs every delivery with both secrets. Pass both wherever a secret goes, and a
delivery signed with either one verifies:

```ts
const event = await opus.webhooks.unwrap(rawBody, headers, [newSecret, oldSecret]);
```

`OPUS_WEBHOOK_SECRET` takes the same as a comma-separated list: `OPUS_WEBHOOK_SECRET=whsec_new,whsec_old`.

### Next.js

`webhookRouteHandler` is a route handler for the App Router (and for any fetch-style runtime: Cloudflare Workers,
Bun, Deno, Hono). It reads the raw body, answers `400` to a request that does not verify, and calls `onEvent` with
the typed event. A body over 5 MB (`MAX_WEBHOOK_BODY_BYTES`) is refused with `413` before anything is verified,
by its `Content-Length` or as soon as the bytes read pass the cap; the Express handler does the same. Return nothing for a `204`, or your own `Response`. It imports nothing from Next.js.

```ts
// app/api/opus/route.ts
import { webhookRouteHandler } from "@opusmn/sdk";

export const POST = webhookRouteHandler({
  // secret: [newSecret, oldSecret], // default: OPUS_WEBHOOK_SECRET
  async onEvent(event) {
    if (event.type === "message.received") await enqueue(event.data.object);
  },
});
```

An error thrown by `onEvent` is not caught: Next.js answers 500 and Opus retries the delivery.

### Express

`expressWebhookHandler` is a middleware with the same behaviour. It imports nothing from Express and also works as
a plain `http.createServer` listener.

The signature covers the raw bytes, so `express.json()` must not parse this route first. Either mount the handler
before `express.json()`, and it reads the request stream itself (up to 5 MB):

```ts
import express from "express";
import { expressWebhookHandler } from "@opusmn/sdk";

const app = express();

app.post(
  "/hooks/opus",
  expressWebhookHandler({
    async onEvent(event, req, res) {
      if (event.type === "post.failed") console.error(event.data.object.last_error);
      // Answer through res, or leave it: the handler answers 204.
    },
  }),
);

app.use(express.json()); // after the webhook route
```

or keep the body raw on that route with `express.raw()`:

```ts
app.post("/hooks/opus", express.raw({ type: "application/json" }), expressWebhookHandler({ onEvent }));
```

If the body was already parsed into an object, the handler cannot verify it: it passes an error that says so to
`next` (a 500) instead of answering 400. An error thrown by `onEvent` goes to `next` as well, and Opus retries.

### Receiving well

Deliveries are at least once and in no particular order: dedupe on `event.id`, and read `opus.events.list()` when
order matters. Answer with a 2xx within 10 seconds and do slow work afterwards.

## Agent toolkit

`@opusmn/sdk/tools` gives an AI agent the Opus API as tools: the same catalogue the Opus MCP server serves (each tool
is an OpenAPI operation with an `x-opus-tool` block), run through this client. Nothing is checked in the toolkit
that matters for safety: every call goes to the API with your key, and the API enforces the scope, workspace,
accounts, caps, handoff and kill switch.

```ts
import Opus from "@opusmn/sdk";
import { Toolkit } from "@opusmn/sdk/tools";

const opus = new Opus({ apiKey: process.env.OPUS_AGENT_KEY }); // an agent key (kind: agent), opus_test_... to start
const toolkit = await Toolkit.forKey(opus, { mode: "suggest" });

toolkit.tools.map((tool) => tool.name); // what this key may call
const result = await toolkit.call("get_conversation_context", { conversation_id: "conv_..." });
result.ok ? result.data : result.error.code;
result.text; // what the model reads
```

| Option | What it does |
|---|---|
| `include`, `exclude` | Only these tools, or never these (names of `TOOL_NAMES`; an unknown name throws) |
| `readOnly` | Only the tools that change nothing |
| `mode: "suggest"` | `send_message` stores a draft (`mode: suggest` fixed, not offered to the model) and the tools that send at once without a draft (`reply_to_comment`, `send_sms`, `send_otp`) are left out |
| `Toolkit.forKey(opus, options)` | Reads `GET /v1/me` once and keeps the tools the key may call, as the MCP server lists them: its scopes (legacy scopes expanded), its workspace and account restrictions (account inputs list the key's accounts), its publish mode; a `message_mode: suggest` key gets suggest mode |
| `new Toolkit(opus, options)` | The same without a request: filtered by the options alone |

Results are never exceptions: `{ ok: true, data, untrusted, text }` or `{ ok: false, error, text }`, where `error`
carries the API's `code`, `hint`, `doc_url`, `retryable` and `details` (or `invalid_input`, `api_unreachable`,
`unknown_tool` of the toolkit itself), so the model can correct itself. What end users wrote (message texts,
participants, comments, lead answers) comes wrapped in `{"untrusted_content": ...}` and `text` starts with a note to
treat it as data, exactly as the MCP server answers. A read, or a write with an idempotency key, is retried like
any SDK call; a write without one (`verify_otp`) is sent once.

### Framework adapters

Each adapter is a subpath export that imports only its framework, an optional peer dependency you install
yourself:

| Import | Framework (checked against) | Gives |
|---|---|---|
| `@opusmn/sdk/ai` | Vercel AI SDK, `ai` 7 (7.0.159) | `aiTools(toolkit)`: a `ToolSet` keyed by name; each output is the `ToolResult`, the model reads its `text` (`toModelOutput`) |
| `@opusmn/sdk/openai-agents` | OpenAI Agents SDK, `@openai/agents` (0.21.0) | `openaiAgentsTools(toolkit)`: non-strict function tools (`strict: false`, the catalogue has optional inputs) |
| `@opusmn/sdk/langchain` | LangChain, `@langchain/core` 1 (1.3.2) | `langchainTools(toolkit)`: `DynamicStructuredTool`s; LangChain checks arguments against the JSON schema |
| `@opusmn/sdk/mastra` | Mastra, `@mastra/core` 1 (1.81.0) | `mastraTools(toolkit)`: `createTool` tools keyed by name, schema through Mastra's `toStandardSchema` |

```ts
import { generateText, stepCountIs } from "ai";
import { aiTools } from "@opusmn/sdk/ai";

const { text } = await generateText({
  model,
  tools: aiTools(await Toolkit.forKey(opus, { mode: "suggest" })),
  stopWhen: stepCountIs(5),
  prompt: "Draft answers to the open conversations of the last hour.",
});
```

The catalogue (`TOOL_DEFINITIONS`: name, description, input JSON schema, MCP hints, scope, operation, untrusted
paths) is generated from the MCP server's own (`pnpm generate` runs `go run ./cmd/mcp -tools`) and a test fails when
it is stale.

## Operations not covered yet

`opus.request()` and `opus.requestList()` call any operation with the client's authentication, version header,
retries, idempotency keys and errors, for operations added to the API after this SDK was generated:

```ts
const result = await opus.request("POST", "/some/new-operation", { body: { name: "value" } });
const page = await opus.requestList("/some/new-list", { query: { limit: 20 } });
```

## Versioning

The API is versioned by date. This SDK sends the version it was generated against in `Opus-Version` on every request,
so its types always match what the API returns, whatever your organization's default version is.

| SDK | API version (`Opus-Version`) |
|---|---|
| 0.2.x | `2026-12-01` |
| 0.1.x | `2026-12-01` |

The SDK follows semantic versioning on its own schedule:

- **Patch**: fixes.
- **Minor**: new resources, methods, parameters and fields; new enum values and error codes. Within an API version
  the API only adds, so your code keeps working.
- **Major**: a new pinned API version that changes or removes something, or a breaking change to the SDK itself.
  The changelog lists what changed and how to move.

While the version is 0.x, minor releases may still change the SDK's own interface. Each release is in
[`CHANGELOG.md`](https://github.com/usukhv/opus-typescript/blob/main/CHANGELOG.md); a release that moves to a new API version adds a row to the table above.

`SDK_VERSION` and `API_VERSION` are exported. Each request also sends `Opus-Client: opus-sdk-ts/<version>`.

## Requirements

Node.js 20 or later, Bun, Deno, or any runtime with `fetch`, `AbortController` and Web Crypto (`crypto.subtle`,
`crypto.randomUUID`). TypeScript 5.0 or later for the types.

## Starters

`examples/nextjs-webhook` and `examples/express` in this repository are small apps that receive webhooks with
this SDK and answer every message of a simulated person in test mode, each with an offline smoke test;
`examples/inbound-agent-ts` answers with a model (or hands the conversation to a person). See
[`examples/README.md`](https://github.com/usukhv/opus-typescript/blob/main/examples/README.md).

## Development

In the package's directory (the root of the public repository; `sdks/typescript` in Opus's main repository):

```sh
pnpm generate    # regenerate src/generated/ from the OpenAPI document and the tool catalogue
pnpm typecheck && pnpm lint && pnpm build && pnpm test
```

The test suite fails when `src/generated/` is stale against the OpenAPI document or the tool catalogue. In the
public repository the generators read `openapi/openapi.json` and `openapi/tools.json`; in Opus's main repository
they bundle them from the API's source with Go. `OPUS_OPENAPI_FILE` and `OPUS_TOOLS_FILE` point them at other
copies. A read-only smoke test against a running API runs when both variables are set:

```sh
OPUS_SDK_LIVE_KEY=opus_live_... OPUS_SDK_LIVE_BASE_URL=https://api.opus.mn/v1 pnpm test
```

## License

MIT
