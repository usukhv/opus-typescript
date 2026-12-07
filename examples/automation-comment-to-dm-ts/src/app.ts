import type { IncomingMessage, ServerResponse } from "node:http";
import { expressWebhookHandler, type WebhookSecret } from "@opusmn/sdk";
import { handleEvent, type HandlerOptions } from "./handler.js";
import { Sessions } from "./sessions.js";

export interface AppOptions extends HandlerOptions {
  /** The endpoint's signing secret (whsec_...); defaults to OPUS_WEBHOOK_SECRET. */
  webhookSecret?: WebhookSecret;
}

/**
 * A plain Node request listener: `POST /hooks/opus` verifies the delivery on its raw body (400 when it does not
 * verify) and handles the event; 204 once done. An error becomes a 500, and Opus retries the delivery.
 */
export function createListener(options: AppOptions): (req: IncomingMessage, res: ServerResponse) => void {
  const { webhookSecret, ...handler } = options;
  const sessions = handler.sessions ?? new Sessions();
  const hook = expressWebhookHandler<IncomingMessage, ServerResponse>({
    secret: webhookSecret,
    onEvent: async (event) => {
      const outcome = await handleEvent(event, { ...handler, sessions });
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
