import { Opus } from "@opusmn/sdk";

/** The simulated person who mentions the account in a story. */
export const PERSON = "100000088";

/** The test Instagram account of this key's test mode. */
export async function testInstagramAccount(opus: Opus): Promise<string> {
  const accounts = await opus.accounts.list({ provider: "instagram_login" });
  const account = accounts.data[0];
  if (!account) throw new Error("No Instagram account in this key's test mode. Use an opus_test_ key of an organization with test mode.");
  return account.id;
}

/**
 * A simulated person mentions the test Instagram account in a story: Opus receives it as a message without text,
 * with `entry_point.type: story_mention`, and delivers `message.received` (and runs the rule).
 */
export async function simulate(opus: Opus): Promise<string> {
  const accountId = await testInstagramAccount(opus);
  const queued = await opus.testHelpers.simulateMessage({
    account_id: accountId,
    from: PERSON,
    name: "saraa.mn",
    entry_point: { type: "story_mention" },
  });
  return `${queued.kind} (story mention) from ${queued.from ?? PERSON} queued for ${accountId}`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  console.log(await simulate(new Opus()));
}
