import { Opus } from "@opusmn/sdk";
import { setUpRule } from "./rule.js";
import { testInstagramAccount } from "./simulate.js";

// Creates the comment-to-DM rule with OPUS_API_KEY (it needs automations:write), dry-runs it and enables it.
//   pnpm create-rule [acct_...]
// Without an account id it takes the test Instagram account of the key's test mode. KEYWORDS (comma separated)
// and DM_TEXT change the rule; DISCLOSURE_TEXT turns on the account's bot disclosure.
const opus = new Opus();
const accountId = process.argv[2] ?? (await testInstagramAccount(opus));
const keywords = process.env.KEYWORDS?.split(",").map((k) => k.trim()).filter(Boolean);
const result = await setUpRule(opus, {
  accountId,
  ...(keywords?.length ? { keywords } : {}),
  ...(process.env.DM_TEXT ? { dmText: process.env.DM_TEXT } : {}),
  ...(process.env.DISCLOSURE_TEXT ? { disclosure: process.env.DISCLOSURE_TEXT } : {}),
});
for (const check of result.test.checks) console.log(`check ${check.condition}: ${check.passed ? "passed" : "failed"} (${check.detail})`);
for (const action of result.test.actions) console.log(`action ${action.index} ${action.type}: would ${action.would}`);
console.log(
  result.enabled
    ? `enabled ${result.rule.id}; start the server with AUTOMATION_ID=${result.rule.id}`
    : `left ${result.rule.id} disabled: ${result.reason}`,
);
