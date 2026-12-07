import { OpusAPIError, OpusConnectionError, type OpusError } from "../errors.js";

/** First backoff delay; it doubles on every attempt up to MAX_BACKOFF_MS. */
export const INITIAL_BACKOFF_MS = 500;
export const MAX_BACKOFF_MS = 8_000;
/**
 * The longest wait the SDK accepts from Retry-After or `retry_after`. A longer one (a daily cap resets at UTC
 * midnight) is not waited out: the error is thrown at once with its `retryAfter`.
 */
export const MAX_ADVISED_WAIT_MS = 60_000;

/**
 * Whether a failed attempt may be repeated. `safe` means repeating cannot run the operation twice: a GET, or a
 * write sent with an Idempotency-Key the operation honours. An unsafe write is repeated only when the API
 * certainly did not run it (429).
 */
export function isRetryable(error: OpusError, safe: boolean): boolean {
  if (error instanceof OpusConnectionError) return safe;
  if (!(error instanceof OpusAPIError)) return false;
  const { status } = error;
  if (status === 429) return true;
  if (status === 409) return error.code === "idempotency_in_progress";
  if (status === 408 || status >= 500) return safe;
  return false;
}

/** Exponential backoff with up to 25% jitter below the nominal delay: 500 ms, 1 s, 2 s, ... capped at 8 s. */
export function backoffDelay(retriesSoFar: number, random: () => number = Math.random): number {
  const nominal = Math.min(INITIAL_BACKOFF_MS * 2 ** retriesSoFar, MAX_BACKOFF_MS);
  return Math.round(nominal * (1 - 0.25 * random()));
}

/**
 * Milliseconds to wait before the next attempt, or null to give up and throw. The API's own advice
 * (`retry_after` in the body or the Retry-After header, already merged into `error.retryAfter`) wins over
 * the backoff.
 */
export function retryDelay(error: OpusError, retriesSoFar: number, maxRetries: number, safe: boolean): number | null {
  if (retriesSoFar >= maxRetries || !isRetryable(error, safe)) return null;
  if (error.retryAfter !== null && error.retryAfter >= 0) {
    const advised = error.retryAfter * 1000;
    if (advised > MAX_ADVISED_WAIT_MS) return null;
    return Math.max(advised, 0);
  }
  return backoffDelay(retriesSoFar);
}

/** Waits `ms`, ending early with the signal's reason when it aborts. */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
