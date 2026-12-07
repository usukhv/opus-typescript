/** The rate limit of the key as the last response reported it. */
export interface RateLimit {
  /** Requests allowed per window. */
  limit: number;
  /** Requests left in the current window. */
  remaining: number;
  /** Seconds until the window resets. */
  reset: number;
}

/** A parsed response with what the headers say about it. */
export interface APIResponse<T> {
  data: T;
  response: Response;
  /** `X-Request-Id`: quote it when asking for support. */
  requestId: string | null;
  /** The `Opus-Version` the API served the request with. */
  apiVersion: string | null;
  rateLimit: RateLimit | null;
  /** True when the API replayed the stored response of an earlier request with the same Idempotency-Key. */
  idempotentReplayed: boolean;
}

function headerInt(headers: Headers, name: string): number | null {
  const value = headers.get(name);
  return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}

export function rateLimitOf(headers: Headers): RateLimit | null {
  const limit = headerInt(headers, "x-ratelimit-limit");
  const remaining = headerInt(headers, "x-ratelimit-remaining");
  const reset = headerInt(headers, "x-ratelimit-reset");
  return limit === null || remaining === null || reset === null ? null : { limit, remaining, reset };
}

export function describeResponse<T>(data: T, response: Response): APIResponse<T> {
  return {
    data,
    response,
    requestId: response.headers.get("x-request-id"),
    apiVersion: response.headers.get("opus-version"),
    rateLimit: rateLimitOf(response.headers),
    idempotentReplayed: response.headers.get("idempotent-replayed") === "true",
  };
}

/**
 * The result of an API call. Await it for the parsed body, or call `withResponse()` for the body together with
 * the response and its headers (request id, rate limit, Idempotent-Replayed).
 */
export class APIPromise<T> implements PromiseLike<T> {
  readonly #response: Promise<APIResponse<T>>;

  constructor(response: Promise<APIResponse<T>>) {
    this.#response = response;
  }

  withResponse(): Promise<APIResponse<T>> {
    return this.#response;
  }

  then<R1 = T, R2 = never>(
    onfulfilled?: ((value: T) => R1 | PromiseLike<R1>) | null,
    onrejected?: ((reason: unknown) => R2 | PromiseLike<R2>) | null,
  ): Promise<R1 | R2> {
    return this.#response.then((r) => r.data).then(onfulfilled, onrejected);
  }

  catch<R = never>(onrejected?: ((reason: unknown) => R | PromiseLike<R>) | null): Promise<T | R> {
    return this.then(undefined, onrejected);
  }

  finally(onfinally?: (() => void) | null): Promise<T> {
    return this.then().finally(onfinally);
  }

  get [Symbol.toStringTag](): string {
    return "APIPromise";
  }
}
