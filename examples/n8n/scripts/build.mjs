// Writes inbound-agent.workflow.json from the node layout below and the Code nodes' sources in code/.
//
//   pnpm -C examples/n8n build
//
// test/workflow.test.ts fails when the committed workflow differs from what this writes, and runs the Code nodes.
// Node types and versions are those of n8n 2.45.7 (webhook 2.2, code 2, httpRequest 4.5, if 2.2, respondToWebhook 1.5).
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

export const OPUS_API = "https://api.opus.mn/v1";
export const API_VERSION = "2026-12-01";
export const LLM_URL = "https://api.openai.com/v1/chat/completions";
export const workflowFile = fileURLToPath(new URL("../inbound-agent.workflow.json", import.meta.url));

const code = (name) => readFileSync(new URL(`../code/${name}.js`, import.meta.url), "utf8");
const opusCredential = { httpHeaderAuth: { id: "opus-api-key", name: "Opus API key" } };
const llmCredential = { httpHeaderAuth: { id: "llm-api-key", name: "LLM API key" } };

function node(id, name, type, typeVersion, position, parameters, extra = {}) {
  return { id, name, type, typeVersion, position, parameters, ...extra };
}

function codeNode(id, name, file, position) {
  return node(id, name, "n8n-nodes-base.code", 2, position, { mode: "runOnceForAllItems", language: "javaScript", jsCode: code(file) });
}

function ifNode(id, name, leftValue, rightValue, position) {
  return node(id, name, "n8n-nodes-base.if", 2.2, position, {
    conditions: {
      options: { caseSensitive: true, leftValue: "", typeValidation: "strict", version: 2 },
      conditions: [{ id: `${id}-condition`, leftValue, rightValue, operator: { type: "string", operation: "equals" } }],
      combinator: "and",
    },
    options: {},
  });
}

function respond(id, name, status, position) {
  return node(id, name, "n8n-nodes-base.respondToWebhook", 1.5, position, { respondWith: "noData", options: { responseCode: status } });
}

/** An HTTP Request to the Opus API with the "Opus API key" credential (header Authorization: Bearer opus_...). */
function opusRequest(id, name, method, url, position, idempotencyKey) {
  const headers = [{ name: "Opus-Version", value: API_VERSION }];
  if (idempotencyKey) headers.push({ name: "Idempotency-Key", value: idempotencyKey });
  const parameters = {
    method,
    url,
    authentication: "genericCredentialType",
    genericAuthType: "httpHeaderAuth",
    sendHeaders: true,
    specifyHeaders: "keypair",
    headerParameters: { parameters: headers },
    options: {},
  };
  if (method !== "GET") Object.assign(parameters, { sendBody: true, contentType: "json", specifyBody: "json", jsonBody: "={{ JSON.stringify($json.body) }}" });
  return node(id, name, "n8n-nodes-base.httpRequest", 4.5, position, parameters, { credentials: opusCredential });
}

const fromVerify = (field) => `$('Verify signature').first().json.${field}`;

export function buildWorkflow() {
  const nodes = [
    node("b3f1c0de-0001-4000-8000-000000000001", "Opus webhook", "n8n-nodes-base.webhook", 2.2, [0, 300], {
      httpMethod: "POST",
      path: "opus-inbound-agent",
      responseMode: "responseNode",
      options: { rawBody: true },
    }, { webhookId: "b3f1c0de-0001-4000-8000-0000000000aa" }),
    codeNode("b3f1c0de-0002-4000-8000-000000000002", "Verify signature", "verify-signature", [220, 300]),
    ifNode("b3f1c0de-0003-4000-8000-000000000003", "Verified?", "={{ $json.route }}", "invalid", [440, 300]),
    respond("b3f1c0de-0004-4000-8000-000000000004", "Reject", 400, [660, 160]),
    respond("b3f1c0de-0005-4000-8000-000000000005", "Accept", 204, [660, 440]),
    ifNode("b3f1c0de-0006-4000-8000-000000000006", "message.received?", `={{ ${fromVerify("route")} }}`, "message", [880, 440]),
    opusRequest("b3f1c0de-0007-4000-8000-000000000007", "Get context", "GET",
      `=${OPUS_API}/conversations/{{ ${fromVerify("conversation_id")} }}/context?messages=20`, [1100, 440]),
    codeNode("b3f1c0de-0008-4000-8000-000000000008", "Build prompt", "build-prompt", [1320, 440]),
    ifNode("b3f1c0de-0009-4000-8000-000000000009", "Answer?", "={{ $json.route }}", "answer", [1540, 440]),
    node("b3f1c0de-0010-4000-8000-000000000010", "Ask the model", "n8n-nodes-base.httpRequest", 4.5, [1760, 440], {
      method: "POST",
      url: LLM_URL,
      authentication: "genericCredentialType",
      genericAuthType: "httpHeaderAuth",
      sendBody: true,
      contentType: "json",
      specifyBody: "json",
      jsonBody: "={{ JSON.stringify($json.request) }}",
      options: { timeout: 60000 },
    }, { credentials: llmCredential, retryOnFail: true, maxTries: 3, waitBetweenTries: 2000, onError: "continueRegularOutput" }),
    codeNode("b3f1c0de-0011-4000-8000-000000000011", "Decide", "decide", [1980, 440]),
    ifNode("b3f1c0de-0012-4000-8000-000000000012", "Reply?", "={{ $json.action }}", "reply", [2200, 440]),
    opusRequest("b3f1c0de-0013-4000-8000-000000000013", "Send reply", "POST", `${OPUS_API}/messages`, [2420, 340],
      `=reply-{{ ${fromVerify("event_id")} }}`),
    opusRequest("b3f1c0de-0014-4000-8000-000000000014", "Hand off", "POST",
      `=${OPUS_API}/conversations/{{ $json.conversation }}/handoff`, [2420, 540], `=handoff-{{ ${fromVerify("event_id")} }}`),
  ];
  const to = (...targets) => ({ main: targets.map((target) => (target ? [{ node: target, type: "main", index: 0 }] : [])) });
  const connections = {
    "Opus webhook": to("Verify signature"),
    "Verify signature": to("Verified?"),
    "Verified?": to("Reject", "Accept"),
    Accept: to("message.received?"),
    "message.received?": to("Get context", null),
    "Get context": to("Build prompt"),
    "Build prompt": to("Answer?"),
    "Answer?": to("Ask the model", null),
    "Ask the model": to("Decide"),
    Decide: to("Reply?"),
    "Reply?": to("Send reply", "Hand off"),
  };
  return { name: "Opus inbound agent", nodes, connections, settings: { executionOrder: "v1" }, pinData: {}, meta: { templateCredsSetupCompleted: false } };
}

export function render() {
  return `${JSON.stringify(buildWorkflow(), null, 2)}\n`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(workflowFile, render());
  console.log("wrote inbound-agent.workflow.json");
}
