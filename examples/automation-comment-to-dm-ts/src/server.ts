import { createServer } from "node:http";
import { Opus } from "@opusmn/sdk";
import { createListener } from "./app.js";
import { chatCompletions } from "./chat.js";

// OPUS_API_KEY (an opus_test_ key to start; it redeems the reply token grants, so it needs inbox:send),
// OPUS_WEBHOOK_SECRET (whsec_... of the endpoint) and the model: LLM_API_KEY, LLM_MODEL and LLM_BASE_URL (an
// OpenAI-compatible API with tool calling). AUTOMATION_ID limits the agent to the runs of one rule;
// BOT_DISCLOSURE is put before the agent's first message when the rule's DM went without the disclosure.
for (const name of ["OPUS_API_KEY", "OPUS_WEBHOOK_SECRET", "LLM_API_KEY", "LLM_MODEL"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set; see README.md`);
    process.exit(1);
  }
}

const chat = chatCompletions({
  baseURL: process.env.LLM_BASE_URL ?? "https://api.openai.com/v1",
  apiKey: process.env.LLM_API_KEY ?? "",
  model: process.env.LLM_MODEL ?? "",
});
const automationIds = new Set((process.env.AUTOMATION_ID ?? "").split(",").filter(Boolean));
const port = Number(process.env.PORT ?? 3000);
const listener = createListener({
  opus: new Opus(),
  chat,
  automationIds,
  ...(process.env.BOT_DISCLOSURE ? { disclosure: process.env.BOT_DISCLOSURE } : {}),
});

createServer(listener).listen(port, () => {
  console.log(`listening on http://localhost:${port}; webhooks go to POST /hooks/opus`);
});
