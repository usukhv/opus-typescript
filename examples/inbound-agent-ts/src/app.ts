import type { IncomingMessage, ServerResponse } from "node:http";
import { expressWebhookHandler, type Opus, type WebhookSecret } from "@opusmn/sdk";
import { handleEvent, type AgentOptions } from "./agent.js";

export interface AppOptions extends AgentOptions {
  opus: Opus;
  /** The endpoint's signing secret (whsec_...); defaults to OPUS_WEBHOOK_SECRET. */
  webhookSecret?: WebhookSecret;
}

/**
 * A plain Node request listener: `POST /hooks/opus` verifies the delivery on its raw body (400 when it does not
 * verify) and runs the agent; 204 once done. An error becomes a 500, and Opus retries the delivery. The SDK's Node
 * handler needs no framework; Express takes the same handler.
 */
export function createListener(options: AppOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const { opus, webhookSecret, ...agent } = options;
  const hook = expressWebhookHandler<IncomingMessage, ServerResponse>({
    secret: webhookSecret,
    onEvent: async (event) => {
      const outcome = await handleEvent(opus, event, agent);
      console.log(`${event.id} ${event.type}: ${JSON.stringify(outcome)}`);
    },
  });
  return (req, res) => {
    if (req.method === "POST" && req.url === "/hooks/opus") {
      void hook(req, res, (error) => {
        console.error(error);
        res.statusCode = 500;
        res.end();
      });
      return;
    }
    res.statusCode = req.method === "GET" && req.url === "/" ? 200 : 404;
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(res.statusCode === 200 ? { ok: true, webhook: "POST /hooks/opus" } : { error: "not found" }));
  };
}
