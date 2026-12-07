import { Opus } from "@opusmn/sdk";
import { setUp } from "./setup.js";
import { testPageAccount } from "./simulate.js";

// Creates the contact fields and the two rules with OPUS_API_KEY (contacts:write, automations:read,
// automations:write, accounts:read), dry-runs each rule and enables it.
//   pnpm create-rules [acct_...]
// Without an account id it takes the test Facebook Page of the key's test mode.
const opus = new Opus();
const accountId = process.argv[2] ?? (await testPageAccount(opus));
const result = await setUp(opus, accountId);
console.log(`fields created: ${result.fields.created.join(", ") || "none"}; there already: ${result.fields.existing.join(", ") || "none"}`);
for (const { rule, test, enabled, reason } of result.rules) {
  for (const check of test.checks) console.log(`  ${rule.name}: check ${check.condition} ${check.passed ? "passed" : "failed"} (${check.detail})`);
  console.log(enabled ? `enabled ${rule.id} (${rule.name})` : `left ${rule.id} (${rule.name}) disabled: ${reason}`);
}
console.log(`share this link (or its QR code, ?format=svg) to start the flow: ${result.link.url}`);
