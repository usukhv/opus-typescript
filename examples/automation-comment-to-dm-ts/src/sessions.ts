/**
 * What the starter remembers of a conversation a rule started: the reply token redeemed from the run's grant and
 * whether the person already got the bot disclosure. In memory, for one process; keep it in Redis or your database
 * when you run several, and never log the token.
 */
export interface Session {
  conversationId: string;
  runId: string;
  /** The reply token: a key for this one conversation (read it, send to it, hand it off). */
  token: string;
  tokenId: string;
  /** Milliseconds since the epoch; the API refuses the token after it. */
  expiresAt: number;
  /** The person got the disclosure already: from the rule's private reply, or from the agent's first message. */
  disclosed: boolean;
}

export class Sessions {
  readonly #byConversation = new Map<string, Session>();

  /** The session of the conversation while its token is valid; an expired one is dropped. */
  get(conversationId: string, now = Date.now()): Session | undefined {
    const session = this.#byConversation.get(conversationId);
    if (session && session.expiresAt <= now) {
      this.#byConversation.delete(conversationId);
      return undefined;
    }
    return session;
  }

  /** Whether the run's grant was redeemed already (a retried `automation.matched` delivery). */
  hasRun(runId: string): boolean {
    for (const session of this.#byConversation.values()) if (session.runId === runId) return true;
    return false;
  }

  set(session: Session): void {
    this.#byConversation.set(session.conversationId, session);
  }

  delete(conversationId: string): void {
    this.#byConversation.delete(conversationId);
  }
}
