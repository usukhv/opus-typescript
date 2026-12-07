import { Opus, type SimulateMessageParams } from "@opusmn/sdk";
import { LINK_REF } from "./setup.js";

/** The simulated person: every step writes as the same person, so the answers land on one contact. */
export const PERSON = "100000055";

/**
 * The test Facebook Page of this key's test mode. Messenger quick replies come back as messages with
 * `entry_point.type: quick_reply`, so the whole flow runs there.
 */
export async function testPageAccount(opus: Opus): Promise<string> {
  const accounts = await opus.accounts.list({ provider: "facebook_page" });
  const account = accounts.data[0];
  if (!account) throw new Error("No Facebook Page in this key's test mode. Use an opus_test_ key of an organization with test mode.");
  return account.id;
}

export type Step =
  | { kind: "start" }
  | { kind: "link" }
  | { kind: "answer"; text: string }
  | { kind: "tap"; payload: string; title: string };

/** What the simulated person does at each step, as `POST /v1/test_helpers/messages` takes it. */
export function messageOf(accountId: string, step: Step): SimulateMessageParams {
  const person = { account_id: accountId, from: PERSON, name: "Bat" };
  switch (step.kind) {
    case "start":
      return { ...person, text: "Бүртгүүлэх" };
    case "link":
      return { ...person, text: "Сайн байна уу", entry_point: { type: "link", ref: LINK_REF } };
    case "answer":
      return { ...person, text: step.text };
    case "tap":
      return { ...person, text: step.title, entry_point: { type: "quick_reply", ref: step.payload } };
  }
}

export async function simulate(opus: Opus, step: Step): Promise<string> {
  const accountId = await testPageAccount(opus);
  const queued = await opus.testHelpers.simulateMessage(messageOf(accountId, step));
  return `${queued.kind} from ${queued.from ?? PERSON} queued for ${accountId}`;
}

function stepOf(args: string[]): Step {
  const [kind, first = "", second = ""] = args;
  if (kind === "link") return { kind: "link" };
  if (kind === "answer") return { kind: "answer", text: first };
  if (kind === "tap") return { kind: "tap", payload: first, title: second || first };
  return { kind: "start" };
}

// pnpm simulate start | link | answer "Бат" | tap lead_budget:gt_5m "5 саяас дээш"
if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(await simulate(new Opus(), stepOf(process.argv.slice(2))));
}
