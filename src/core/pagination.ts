import { OpusError } from "../errors.js";
import { APIPromise } from "./api-promise.js";

/** The list envelope of the v1 contract. */
export interface ListEnvelope<T> {
  object: string;
  data: T[];
  has_more: boolean;
  next_cursor: string | null;
}

/** Loads the page after `cursor` with the same filters as the first one. */
export type PageLoader<T> = (cursor: string) => PagePromise<T>;

/**
 * One page of a list. `data` holds its items; `nextPage()` loads the next one. Iterating a page with
 * `for await` yields its items and those of every later page.
 */
export class Page<T> implements AsyncIterable<T> {
  readonly data: T[];
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
  /** The envelope as the API sent it, with any members of a particular list (such as `group_by`). */
  readonly body: ListEnvelope<T>;
  readonly #load: PageLoader<T>;

  constructor(body: ListEnvelope<T>, load: PageLoader<T>) {
    this.body = body;
    this.data = Array.isArray(body.data) ? body.data : [];
    this.hasMore = body.has_more === true;
    this.nextCursor = typeof body.next_cursor === "string" && body.next_cursor !== "" ? body.next_cursor : null;
    this.#load = load;
  }

  hasNextPage(): boolean {
    return this.hasMore && this.nextCursor !== null;
  }

  /** Loads the next page. Check `hasNextPage()` first: on the last page this throws. */
  nextPage(): PagePromise<T> {
    if (this.nextCursor === null || !this.hasMore) {
      throw new OpusError({ message: "This is the last page; check hasNextPage() before calling nextPage()." });
    }
    return this.#load(this.nextCursor);
  }

  /** This page and every later one. */
  async *iterPages(): AsyncGenerator<Page<T>, void, undefined> {
    yield this;
    let next = this.hasNextPage() ? await this.nextPage() : null;
    while (next !== null) {
      yield next;
      next = next.hasNextPage() ? await next.nextPage() : null;
    }
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    for await (const page of this.iterPages()) {
      yield* page.data;
    }
  }
}

/** A pending first page: await it for the `Page`, or iterate it with `for await` for every item of every page. */
export class PagePromise<T> extends APIPromise<Page<T>> implements AsyncIterable<T> {
  async *[Symbol.asyncIterator](): AsyncGenerator<T, void, undefined> {
    const page = await this;
    yield* page;
  }
}
