import express, { type Express } from "express";
import { expressWebhookHandler, type Opus, type WebhookSecret } from "@opusmn/sdk";
import { answer } from "./reply.js";

export interface AppOptions {
  opus: Opus;
  /** The endpoint's signing secret (whsec_...); defaults to OPUS_WEBHOOK_SECRET. */
  webhookSecret?: WebhookSecret;
}

/**
 * The webhook route is mounted before express.json(): the signature covers the raw bytes, which a JSON parser would
 * consume. The handler answers 400 to a delivery that does not verify and 204 once `answer` is done; an error in
 * `answer` becomes a 500, and Opus retries the delivery.
 */
export function createApp({ opus, webhookSecret }: AppOptions): Express {
  const app = express();
  app.post("/hooks/opus", expressWebhookHandler({ secret: webhookSecret, onEvent: (event) => answer(opus, event) }));
  app.use(express.json());
  app.get("/", (_req, res) => {
    res.json({ ok: true, webhook: "POST /hooks/opus" });
  });
  return app;
}
