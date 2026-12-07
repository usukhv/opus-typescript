import { Opus } from "@opusmn/sdk";

/** The simulated person: the same id comments and then writes, so both land with the same contact. */
export const PERSON = "100000077";

/** The test Instagram account of this key's test mode. */
export async function testInstagramAccount(opus: Opus): Promise<string> {
  const accounts = await opus.accounts.list({ provider: "instagram_login" });
  const account = accounts.data[0];
  if (!account) throw new Error("No Instagram account in this key's test mode. Use an opus_test_ key of an organization with test mode.");
  return account.id;
}

/**
 * `comment`: the simulated person comments under a post of the test Instagram account (the rule DMs them).
 * `reply`: the same person writes in the DM conversation (the agent answers).
 */
export async function simulate(opus: Opus, kind: "comment" | "reply", text: string): Promise<string> {
  const accountId = await testInstagramAccount(opus);
  const queued =
    kind === "comment"
      ? await opus.testHelpers.simulateComment({ account_id: accountId, from: PERSON, name: "bold.mn", text })
      : await opus.testHelpers.simulateMessage({ account_id: accountId, from: PERSON, name: "bold.mn", text });
  return `${queued.kind} from ${queued.from ?? PERSON} queued for ${accountId}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const kind = process.argv[2] === "reply" ? "reply" : "comment";
  const text = process.argv[3] ?? (kind === "comment" ? "What is the price?" : "Do you deliver to Darkhan?");
  console.log(await simulate(new Opus(), kind, text));
}
