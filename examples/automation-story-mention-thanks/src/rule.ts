import type { Automation, AutomationCreateParams, AutomationTest, Opus } from "@opusmn/sdk";

/** What the story mention rule says; every member but the account has a default. */
export interface RuleOptions {
  /** The Instagram account whose story mentions the rule answers (`acct_...`). */
  accountId: string;
  /** The thank-you message (2000 characters at most; Instagram's own limit applies when it is sent). */
  text?: string;
  /** The tag the person's contact gets. */
  tag?: string;
  /** One thank-you per conversation within this many seconds (60 to 2592000). Default one day. */
  cooldownSeconds?: number;
}

export const THANKS_EN = "Thank you for mentioning us in your story! It means a lot to us.";
/** The same thank-you in Mongolian, for accounts that write to their followers in Mongolian. */
export const THANKS_MN = "Биднийг story-доо дурдсанд баярлалаа! Таны дэмжлэг бидэнд их үнэ цэнэтэй.";
export const DEFAULT_TAG = "story_mention";

/**
 * The rule: on an Instagram message whose entry point is a story mention, reply with a thank-you and tag the
 * person's contact, at most once per conversation a day. Created disabled: it is enabled once a dry run says it
 * would run.
 */
export function storyMentionRule(options: RuleOptions): AutomationCreateParams {
  return {
    name: "Story mention thanks (starter)",
    on: "message.received",
    status: "disabled",
    match: { entry_point_type: "story_mention", channel: "instagram", accounts: [options.accountId] },
    actions: [
      { type: "reply", text: options.text ?? THANKS_EN },
      { type: "tag", tags: [options.tag ?? DEFAULT_TAG] },
    ],
    limits: { cooldown_seconds: options.cooldownSeconds ?? 86_400 },
    metadata: { starter: "story-mention-thanks" },
  };
}

export interface SetupOptions extends RuleOptions {
  /** A conversation of the account for the dry run; without it the sample names the account only. */
  conversationId?: string;
}

export interface SetupResult {
  rule: Automation;
  test: AutomationTest;
  enabled: boolean;
  /** Why the rule stayed disabled, when it did. */
  reason?: string;
}

/**
 * Creates the rule disabled, dry-runs it on a sample story mention, and enables it only when the dry run says it
 * would run with every action. A rule that would not stays disabled, with the reason.
 */
export async function setUpRule(opus: Opus, options: SetupOptions): Promise<SetupResult> {
  const rule = await opus.automations.create(storyMentionRule(options));
  const where = options.conversationId ? { conversation_id: options.conversationId } : { account_id: options.accountId };
  const test = await opus.automations.test(rule.id, { sample: { ...where, entry_point_type: "story_mention" } });
  // A sample that names only the account has no conversation to reply in, so its reply is predicted as skipped
  // with `no_conversation`; that says nothing about a real story mention, which always brings its conversation.
  const expected = (action: AutomationTest["actions"][number]) =>
    action.would === "run" || (!options.conversationId && action.would === "skip" && action.reason === "no_conversation");
  const failing = test.actions.find((action) => !expected(action));
  if (!test.would_run || failing) {
    const reason = failing ? `${failing.type} would ${failing.would}: ${failing.reason ?? failing.detail}` : (test.reason ?? "no_match");
    return { rule, test, enabled: false, reason };
  }
  return { rule: await opus.automations.enable(rule.id), test, enabled: true };
}
