import { createHmac } from "node:crypto";
import * as nodeCrypto from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { API_VERSION, OPUS_API, render, workflowFile } from "../scripts/build.mjs";

// Offline: the workflow's structure is checked, and its Code nodes run here with the globals n8n gives them
// ($input, $, $env, require, this.helpers), on the shared fixtures of examples/testdata.

interface WorkflowNode {
  name: string;
  type: string;
  typeVersion: number;
  parameters: Record<string, unknown>;
  credentials?: Record<string, { id: string; name: string }>;
}
interface Workflow {
  nodes: WorkflowNode[];
  connections: Record<string, { main: { node: string }[][] }>;
}

const SECRET = "whsec_smoke_test_secret";
const EVENT = readFileSync(new URL("../../testdata/message-received.json", import.meta.url), "utf8");
const CONTEXT = JSON.parse(readFileSync(new URL("../../testdata/conversation-context.json", import.meta.url), "utf8")) as Record<string, unknown>;
const TEXT = readFileSync(workflowFile, "utf8");
const WORKFLOW = JSON.parse(TEXT) as Workflow;

type Item = { json: Record<string, unknown> };
const AsyncFunction = Object.getPrototypeOf(async () => undefined).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<Item[]>;

/** Runs a Code node's source as n8n does: the body of an async function, `this.helpers` bound. */
async function runCode(name: string, input: unknown, nodes: Record<string, unknown> = {}, env: Record<string, string> = {}, raw = ""): Promise<Record<string, unknown>> {
  const source = WORKFLOW.nodes.find((n) => n.name === name)?.parameters.jsCode;
  if (typeof source !== "string") throw new Error(`no Code node ${name}`);
  const fn = new AsyncFunction("$input", "$", "$env", "require", "Buffer", source);
  const helpers = { getBinaryDataBuffer: async () => Buffer.from(raw, "utf8") };
  const first = (json: unknown) => ({ first: () => ({ json }) });
  const items = await fn.call({ helpers }, first(input), (node: string) => first(nodes[node]), env, (id: string) => (id === "crypto" ? nodeCrypto : undefined), Buffer);
  const out = items[0]?.json;
  if (!out) throw new Error(`${name} returned no item`);
  return out;
}

function headers(body: string, secret = SECRET, t = Math.floor(Date.now() / 1000)) {
  return { "opus-signature": `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${body}`).digest("hex")}` };
}

describe("n8n workflow", () => {
  it("is what scripts/build.mjs writes; run `pnpm -C examples/n8n build` when this fails", () => {
    expect(TEXT).toBe(render());
  });

  it("connects only nodes it has, with the n8n 2.45 node versions and no secrets", () => {
    const names = WORKFLOW.nodes.map((n) => n.name);
    expect(new Set(names).size).toBe(names.length);
    for (const [from, { main }] of Object.entries(WORKFLOW.connections)) {
      expect(names).toContain(from);
      for (const target of main.flat()) expect(names).toContain(target.node);
    }
    const versions = Object.fromEntries(WORKFLOW.nodes.map((n) => [n.type, n.typeVersion]));
    expect(versions).toEqual({
      "n8n-nodes-base.webhook": 2.2,
      "n8n-nodes-base.code": 2,
      "n8n-nodes-base.if": 2.2,
      "n8n-nodes-base.respondToWebhook": 1.5,
      "n8n-nodes-base.httpRequest": 4.5,
    });
    expect(TEXT).not.toMatch(/opus_(live|test)_[A-Za-z0-9]{6,}|whsec_[A-Za-z0-9]{6,}|sk-[A-Za-z0-9]{10,}/);
    const opusCalls = WORKFLOW.nodes.filter((n) => String(n.parameters.url ?? "").includes(OPUS_API));
    expect(opusCalls.map((n) => n.name)).toEqual(["Get context", "Send reply", "Hand off"]);
    for (const call of opusCalls) {
      expect(call.credentials?.httpHeaderAuth?.name).toBe("Opus API key");
      expect(JSON.stringify(call.parameters)).toContain(API_VERSION);
    }
  });

  it("verifies the signature on the raw body and routes the event", async () => {
    const verify = (h: Record<string, string>, env: Record<string, string> = { OPUS_WEBHOOK_SECRET: `whsec_old,${SECRET}` }) =>
      runCode("Verify signature", { headers: h }, {}, env, EVENT);
    expect(await verify(headers(EVENT))).toEqual({
      route: "message",
      event_id: "evt_hny6ppjf7s6js6rt1yf8tz3bb8",
      conversation_id: "conv_06gx78qz55y7fenx2fk23c3g34",
    });
    expect(await verify(headers(EVENT, "whsec_wrong"))).toEqual({ route: "invalid" });
    expect(await verify(headers(EVENT, SECRET, 1_000_000))).toEqual({ route: "invalid" });
    await expect(verify(headers(EVENT), {})).rejects.toThrow(/OPUS_WEBHOOK_SECRET/);
    const other = JSON.stringify({ ...JSON.parse(EVENT), type: "message.sent" });
    expect(await runCode("Verify signature", { headers: headers(other) }, {}, { OPUS_WEBHOOK_SECRET: SECRET }, other)).toMatchObject({ route: "ignore" });
  });

  it("builds the model request from the context, or skips", async () => {
    const built = await runCode("Build prompt", CONTEXT);
    expect(built).toMatchObject({ route: "answer", mode: "send", request: { tool_choice: "required" } });
    const request = built.request as { messages: { role: string; content: string }[] };
    expect(request.messages[1]).toEqual({ role: "user", content: "Is my order ready?" });
    const human = { ...CONTEXT, handoff: { state: "human" } };
    expect(await runCode("Build prompt", human)).toMatchObject({ route: "skip" });
    const blocked = { ...CONTEXT, capabilities: { can_send: false, reason: "recipient_blocked" } };
    expect(await runCode("Build prompt", blocked)).toEqual({ route: "skip", reason: "cannot send text now: recipient_blocked" });
  });

  it("decides a reply, a handoff, or a handoff when the model failed", async () => {
    const nodes = { "Verify signature": { conversation_id: "conv_1" }, "Build prompt": { mode: "send" } };
    const call = (name: string, args: unknown) => ({ choices: [{ message: { tool_calls: [{ function: { name, arguments: JSON.stringify(args) } }] } }] });
    expect(await runCode("Decide", call("reply", { text: "Today." }), nodes)).toEqual({ action: "reply", body: { conversation: "conv_1", text: "Today." } });
    expect(await runCode("Decide", call("handoff", { reason: "refund" }), nodes)).toEqual({ action: "handoff", conversation: "conv_1", body: { reason: "refund" } });
    expect(await runCode("Decide", { error: { message: "503" } }, nodes)).toMatchObject({ action: "handoff", body: { reason: "the assistant is unavailable" } });
    const suggest = { ...nodes, "Build prompt": { mode: "suggest" } };
    expect(await runCode("Decide", call("reply", { text: "Draft" }), suggest)).toMatchObject({ body: { mode: "suggest" } });
  });
});
