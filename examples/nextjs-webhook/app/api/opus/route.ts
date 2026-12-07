import { createWebhookRoute } from "../../../lib/handler";

// Register https://<your host>/api/opus as the webhook endpoint. Node.js runtime: the SDK verifies with Web Crypto,
// which the Edge runtime has too.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = createWebhookRoute();
