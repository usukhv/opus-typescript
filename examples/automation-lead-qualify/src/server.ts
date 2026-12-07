import { createServer } from "node:http";
import { Opus } from "@opusmn/sdk";
import { createListener } from "./app.js";
import { starterRuleIds } from "./setup.js";

// OPUS_API_KEY (an opus_test_ key to start: inbox:read, inbox:send, contacts:write and automations:read) and
// OPUS_WEBHOOK_SECRET (whsec_... of the endpoint). The starter's rules are found by their metadata at start, so
// run `pnpm create-rules` first, and restart after you change them.
for (const name of ["OPUS_API_KEY", "OPUS_WEBHOOK_SECRET"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set; see README.md`);
    process.exit(1);
  }
}

const opus = new Opus();
const ruleIds = await starterRuleIds(opus);
if (!ruleIds.size) console.error("No enabled lead-qualify rule; run `pnpm create-rules` first.");
const port = Number(process.env.PORT ?? 3000);

createServer(createListener({ opus, ruleIds })).listen(port, () => {
  console.log(`listening on http://localhost:${port} for the rules ${[...ruleIds].join(", ") || "(none)"}; webhooks go to POST /hooks/opus`);
});
