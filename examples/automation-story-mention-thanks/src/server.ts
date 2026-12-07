import { createServer } from "node:http";
import { Opus } from "@opusmn/sdk";
import { createListener } from "./app.js";

// OPUS_API_KEY (an opus_test_ key to start) and OPUS_WEBHOOK_SECRET (whsec_... of the endpoint). STORY_RULE_ID is
// the rule `pnpm create-rule` made: while it is enabled the rule thanks people and the server only covers its
// failed replies. THANKS_TEXT changes the thank-you the server sends without the rule.
for (const name of ["OPUS_API_KEY", "OPUS_WEBHOOK_SECRET"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set; see README.md`);
    process.exit(1);
  }
}

const port = Number(process.env.PORT ?? 3000);
const listener = createListener({
  opus: new Opus(),
  ...(process.env.STORY_RULE_ID ? { ruleId: process.env.STORY_RULE_ID } : {}),
  ...(process.env.THANKS_TEXT ? { text: process.env.THANKS_TEXT } : {}),
});

createServer(listener).listen(port, () => {
  console.log(`listening on http://localhost:${port}; webhooks go to POST /hooks/opus`);
});
