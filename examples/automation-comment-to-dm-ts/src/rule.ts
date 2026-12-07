import type { Automation, AutomationCreateParams, AutomationTest, Opus } from "@opusmn/sdk";

/** What the comment-to-DM rule says; every member but the account has a default. */
export interface RuleOptions {
  /** The Instagram account or Facebook Page whose comments the rule answers (`acct_...`). */
  accountId: string;
  /** Words that start the DM, in any language; matched at the start of a word, ignoring case and accents. */
  keywords?: string[];
  /** Platform ids of the posts whose comments count; none means every post of the account. */
  posts?: string[];
  /** The one private reply a commenter gets (1000 characters at most). */
  dmText?: string;
  /** The tag the commenter's contact gets. */
  tag?: string;
  /** Seconds the reply token grant of each run can be redeemed, and the token's lifetime: 60 to 3600. */
  grantSeconds?: number;
}

export const DEFAULT_KEYWORDS = ["price", "how much", "үнэ"];
export const DEFAULT_DM =
  "Thanks for your comment! Our prices are at https://example.com/prices. Reply here if you have a question.";

/**
 * The rule: on a comment with one of the keywords, send the commenter one private reply, tag their contact, and
 * give the run a reply token grant (`notify`) so the agent can answer what they write back. Created disabled: it
 * is enabled once a dry run says it would run.
 */
export function commentToDmRule(options: RuleOptions): AutomationCreateParams {
  return {
    name: "Comment to DM (starter)",
    on: "comment.received",
    status: "disabled",
    match: {
      keywords: options.keywords ?? DEFAULT_KEYWORDS,
      keyword_mode: "contains",
      accounts: [options.accountId],
      ...(options.posts?.length ? { posts: options.posts } : {}),
    },
    actions: [
      { type: "private_reply", text: options.dmText ?? DEFAULT_DM },
      { type: "tag", tags: [options.tag ?? "commented_price"] },
      { type: "notify", reply_token: true, expires_in: options.grantSeconds ?? 3600 },
    ],
    metadata: { starter: "comment-to-dm" },
  };
}

export interface SetupOptions extends RuleOptions {
  /** The comment text the dry run tries; it should match the keywords. */
  sampleText?: string;
  /** The account's bot disclosure, sent with the first automated message to each person; off when not set. */
  disclosure?: string;
}

export interface SetupResult {
  rule: Automation;
  test: AutomationTest;
  enabled: boolean;
  /** Why the rule stayed disabled, when it did. */
  reason?: string;
}

/**
 * Sets the account's disclosure (when asked), creates the rule disabled, dry-runs it on a sample comment, and
 * enables it only when the dry run says it would run with every action. A rule that would not stays disabled,
 * with the reason, for you to fix with `PATCH /v1/automations/{id}`.
 */
export async function setUpRule(opus: Opus, options: SetupOptions): Promise<SetupResult> {
  if (options.disclosure) {
    await opus.accounts.updateAutomationSettings(options.accountId, {
      disclosure: { enabled: true, text: options.disclosure, when: "first_automated_message" },
    });
  }
  const rule = await opus.automations.create(commentToDmRule(options));
  const keyword = (options.keywords ?? DEFAULT_KEYWORDS)[0] ?? "price";
  const test = await opus.automations.test(rule.id, {
    sample: { account_id: options.accountId, text: options.sampleText ?? `What is the ${keyword}?` },
  });
  const failing = test.actions.find((action) => action.would !== "run");
  if (!test.would_run || failing) {
    const reason = failing ? `${failing.type} would ${failing.would}: ${failing.reason ?? failing.detail}` : (test.reason ?? "no_match");
    return { rule, test, enabled: false, reason };
  }
  return { rule: await opus.automations.enable(rule.id), test, enabled: true };
}
