import { Opus, webhookRouteHandler, type WebhookSecret } from "@opusmn/sdk";
import { answer } from "./reply";

let client: Opus | undefined;

/**
 * The API client, made on first use so that `next build` needs no key. OPUS_API_KEY and, optionally, OPUS_BASE_URL;
 * without OPUS_BASE_URL it calls the staging API, where test mode runs.
 */
export function defaultOpus(): Opus {
  client ??= new Opus();
  return client;
}

/**
 * The webhook route: reads the raw body, answers 400 to a delivery that does not verify and 204 once `answer` is
 * done. An error in `answer` becomes a 500, and Opus retries the delivery. The secret defaults to OPUS_WEBHOOK_SECRET.
 */
export function createWebhookRoute(opus: () => Opus = defaultOpus, secret?: WebhookSecret): (request: Request) => Promise<Response> {
  return webhookRouteHandler({ secret, onEvent: (event) => answer(opus(), event) });
}
