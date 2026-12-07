import { Opus } from "@opusmn/sdk";
import { createApp } from "./app.js";

// OPUS_API_KEY (an opus_test_ key to start), OPUS_WEBHOOK_SECRET (whsec_... of the endpoint) and, optionally,
// OPUS_BASE_URL. Without OPUS_BASE_URL the client calls the staging API, where test mode runs.
for (const name of ["OPUS_API_KEY", "OPUS_WEBHOOK_SECRET"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set; see README.md`);
    process.exit(1);
  }
}

const opus = new Opus();
const port = Number(process.env.PORT ?? 3000);

createApp({ opus }).listen(port, () => {
  console.log(`listening on http://localhost:${port}; webhooks go to POST /hooks/opus`);
});
