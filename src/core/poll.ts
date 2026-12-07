import { OpusError, OpusWaitTimeoutError } from "../errors.js";
import { sleep } from "./retry.js";
import type { RequestOptions } from "./transport.js";

/** Default total time a `waitFor` or `sendAndWait` helper waits. */
export const DEFAULT_WAIT_TIMEOUT_MS = 60_000;
/** Default delay before the first poll; each later delay is half as long again, up to MAX_POLL_INTERVAL_MS. */
export const DEFAULT_POLL_INTERVAL_MS = 1_000;
export const MAX_POLL_INTERVAL_MS = 5_000;

/** Options of the helpers that poll a resource until it reaches a final state. */
export interface WaitOptions<T> {
  /** Milliseconds to wait in total before an `OpusWaitTimeoutError`. Default 60000. */
  timeout?: number | undefined;
  /** Milliseconds before the first poll; later delays grow by half, up to 5000. Default 1000. */
  pollInterval?: number | undefined;
  /** Ends the wait early; the helper rejects with the signal's reason. */
  signal?: AbortSignal | undefined;
  /** Your own test of "done", replacing the default set of final statuses (for example wait for `delivered`). */
  until?: ((resource: T) => boolean) | undefined;
}

export interface PollRequest<T> {
  /** Loads the resource once. */
  load: (options: RequestOptions) => PromiseLike<T>;
  /** The default test of a final state. */
  done: (resource: T) => boolean;
  /** Names the resource in the timeout message, such as `message msg_...`. */
  describe: (resource: T) => string;
  /** The resource as already known, to skip the first load. */
  initial?: T | undefined;
}

function positive(name: string, value: number | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value < 0) throw new OpusError({ message: `${name} must be a number of 0 or more.` });
  return value;
}

/**
 * Loads a resource until `until` (or the default `done`) accepts it. The resource is always checked once more
 * when the time runs out, then an `OpusWaitTimeoutError` carries it as last seen.
 */
export async function pollUntil<T>(request: PollRequest<T>, options: WaitOptions<T> = {}): Promise<T> {
  const timeout = positive("timeout", options.timeout, DEFAULT_WAIT_TIMEOUT_MS);
  let interval = Math.max(1, positive("pollInterval", options.pollInterval, DEFAULT_POLL_INTERVAL_MS));
  const { signal } = options;
  const done = options.until ?? request.done;
  const requestOptions: RequestOptions = signal ? { signal } : {};
  const deadline = Date.now() + timeout;

  let current = request.initial ?? (await request.load(requestOptions));
  for (;;) {
    if (done(current)) return current;
    const left = deadline - Date.now();
    if (left <= 0) {
      throw new OpusWaitTimeoutError({
        message: `Gave up after ${timeout} ms: ${request.describe(current)} has not reached a final state yet.`,
        resource: current,
      });
    }
    await sleep(Math.min(interval, left), signal);
    current = await request.load(requestOptions);
    interval = Math.min(interval * 1.5, MAX_POLL_INTERVAL_MS);
  }
}
