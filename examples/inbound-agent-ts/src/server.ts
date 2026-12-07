import { createServer } from "node:http";
import { Opus } from "@opusmn/sdk";
import { createListener } from "./app.js";
import { chatCompletionsModel } from "./openai-compatible.js";

// OPUS_API_KEY (an opus_test_ key to start), OPUS_WEBHOOK_SECRET (whsec_... of the endpoint), and the model:
// LLM_API_KEY, LLM_MODEL and LLM_BASE_URL (an OpenAI-compatible API). AGENT_MODE=suggest stores drafts instead of
// sending. Without OPUS_BASE_URL the client calls the staging API, where test mode runs.
for (const name of ["OPUS_API_KEY", "OPUS_WEBHOOK_SECRET", "LLM_API_KEY", "LLM_MODEL"]) {
  if (!process.env[name]) {
    console.error(`${name} is not set; see README.md`);
    process.exit(1);
  }
}

const model = chatCompletionsModel({
  baseURL: process.env.LLM_BASE_URL ?? "https://api.openai.com/v1",
  apiKey: process.env.LLM_API_KEY ?? "",
  model: process.env.LLM_MODEL ?? "",
});
const mode = process.env.AGENT_MODE === "suggest" ? "suggest" : "send";
const port = Number(process.env.PORT ?? 3000);

createServer(createListener({ opus: new Opus(), model, mode })).listen(port, () => {
  console.log(`listening on http://localhost:${port} (${mode} mode); webhooks go to POST /hooks/opus`);
});
