import { Opus } from "@opusmn/sdk";
import { setUpRule, THANKS_EN, THANKS_MN } from "./rule.js";
import { testInstagramAccount } from "./simulate.js";

// Creates the story mention rule with OPUS_API_KEY (it needs automations:write and automations:read), dry-runs it
// and enables it.
//   pnpm create-rule [acct_...]
// Without an account id it takes the test Instagram account of the key's test mode. THANKS_TEXT changes the
// thank-you; THANKS_LANG=mn uses the Mongolian one.
const opus = new Opus();
const accountId = process.argv[2] ?? (await testInstagramAccount(opus));
const text = process.env.THANKS_TEXT ?? (process.env.THANKS_LANG === "mn" ? THANKS_MN : THANKS_EN);
const result = await setUpRule(opus, { accountId, text });
for (const check of result.test.checks) console.log(`check ${check.condition}: ${check.passed ? "passed" : "failed"} (${check.detail})`);
for (const action of result.test.actions) console.log(`action ${action.index} ${action.type}: would ${action.would}${action.reason ? ` (${action.reason})` : ""}`);
console.log(
  result.enabled
    ? `enabled ${result.rule.id}; start the server with STORY_RULE_ID=${result.rule.id}`
    : `left ${result.rule.id} disabled: ${result.reason}`,
);
