import type {
  AccountLink,
  Automation,
  AutomationCreateParams,
  AutomationTest,
  AutomationTestParams,
  ContactFieldCreateParams,
  Opus,
} from "@opusmn/sdk";
import { QUESTIONS, STAGES } from "./questions.js";

/** Marks the starter's rules, so the server finds them (`metadata.starter`). */
export const STARTER = "lead-qualify";
/** The `ref` of the link that starts the flow (m.me, ig.me, wa.me or t.me with it). */
export const LINK_REF = "lead";
export const KEYWORDS = ["бүртгүүл", "signup", "lead"];

const enumOf = (key: string, label: string, options: readonly string[]): ContactFieldCreateParams => ({
  key,
  label,
  type: "enum",
  options: [...options],
});

/**
 * The contact fields the flow keeps its state and answers in. `lead_stage` is where the person is,
 * `lead_last_message` the last message handled (so a retried delivery, or the trigger message arriving after
 * its run, is not taken for an answer) and `lead_reasked` whether the current question was asked again.
 */
export const FIELDS: ContactFieldCreateParams[] = [
  enumOf("lead_stage", "Lead: stage", STAGES),
  enumOf("lead_source", "Lead: source", ["keyword", "link"]),
  { key: "lead_name", label: "Lead: name", type: "string" },
  enumOf("lead_interest", "Lead: interest", QUESTIONS.interest.options.map((o) => o.value)),
  enumOf("lead_budget", "Lead: budget", QUESTIONS.budget.options.map((o) => o.value)),
  enumOf("lead_timeline", "Lead: timeline", QUESTIONS.timeline.options.map((o) => o.value)),
  { key: "lead_last_message", label: "Lead: last message handled", type: "string" },
  { key: "lead_reasked", label: "Lead: question asked again", type: "boolean" },
];

/** Creates the fields the organization does not have yet; existing ones are left as they are. */
export async function ensureFields(opus: Opus): Promise<{ created: string[]; existing: string[] }> {
  const have = new Set<string>();
  for await (const field of opus.contactFields.list({ limit: 100 })) {
    if (field.status === "active") have.add(field.key);
  }
  const created: string[] = [];
  for (const field of FIELDS) {
    if (have.has(field.key)) continue;
    await opus.contactFields.create(field, { idempotencyKey: `lead-field-${field.key}` });
    created.push(field.key);
  }
  return { created, existing: FIELDS.map((f) => f.key).filter((key) => have.has(key)) };
}

/** On a message with a keyword: tag the contact and record the source. The questions come from the webhook. */
export function keywordRule(accountId: string): AutomationCreateParams {
  return {
    name: "Lead qualify: keyword (starter)",
    on: "message.received",
    status: "disabled",
    match: { keywords: KEYWORDS, keyword_mode: "contains", accounts: [accountId] },
    actions: [
      { type: "tag", tags: ["lead"] },
      { type: "set_field", key: "lead_source", value: "keyword" },
    ],
    metadata: { starter: STARTER },
  };
}

/** On a message that came through the link with `ref=lead` (or its QR code). */
export function linkRule(accountId: string): AutomationCreateParams {
  return {
    name: "Lead qualify: link (starter)",
    on: "message.received",
    status: "disabled",
    match: { entry_point_type: "link", ref: LINK_REF, accounts: [accountId] },
    actions: [
      { type: "tag", tags: ["lead"] },
      { type: "set_field", key: "lead_source", value: "link" },
    ],
    metadata: { starter: STARTER },
  };
}

export interface RuleResult {
  rule: Automation;
  test: AutomationTest;
  enabled: boolean;
  reason?: string;
}

/** Creates the rule disabled, dry-runs it on the sample and enables it only when every action would run. */
async function createTested(opus: Opus, params: AutomationCreateParams, sample: AutomationTestParams["sample"]): Promise<RuleResult> {
  const rule = await opus.automations.create(params);
  const test = await opus.automations.test(rule.id, { sample });
  const failing = test.actions.find((action) => action.would !== "run");
  if (!test.would_run || failing) {
    const reason = failing ? `${failing.type} would ${failing.would}: ${failing.reason ?? failing.detail}` : (test.reason ?? "no_match");
    return { rule, test, enabled: false, reason };
  }
  return { rule: await opus.automations.enable(rule.id), test, enabled: true };
}

export interface SetupResult {
  fields: { created: string[]; existing: string[] };
  rules: RuleResult[];
  /** The link to share for the entry point path (Messenger, Instagram, WhatsApp, Telegram accounts). */
  link: AccountLink;
}

/** The fields, then the two rules (each dry-run before it is enabled), then the link that starts the flow. */
export async function setUp(opus: Opus, accountId: string): Promise<SetupResult> {
  const fields = await ensureFields(opus);
  const rules = [
    await createTested(opus, keywordRule(accountId), { account_id: accountId, text: "Бүртгүүлэх" }),
    await createTested(opus, linkRule(accountId), { account_id: accountId, ref: LINK_REF, entry_point_type: "link" }),
  ];
  const link = await opus.accounts.link(accountId, { ref: LINK_REF });
  return { fields, rules, link };
}

/** The ids of the starter's enabled rules, for the server. */
export async function starterRuleIds(opus: Opus): Promise<Set<string>> {
  const ids = new Set<string>();
  for await (const rule of opus.automations.list({ status: "enabled", on: "message.received" })) {
    if (rule.metadata.starter === STARTER) ids.add(rule.id);
  }
  return ids;
}
