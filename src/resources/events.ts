import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type { Event, EventListParams } from "../types.js";
import { APIResource } from "./resource.js";

export class Events extends APIResource {
  /**
   * Pages the organization's event log, oldest first. The last page still carries `nextCursor`: keep it and pass
   * it as `cursor` later to read only newer events. A cursor older than 30 days answers 410 `cursor_expired`.
   * With `order: "desc"` the log is read newest first and the last page has no cursor; `since` keeps the
   * events from a time on.
   */
  list(params?: EventListParams, options?: RequestOptions): PagePromise<Event> {
    return this.page("listEvents", { query: params, options });
  }

  /** One event by its `evt_` id, readable for 90 days. */
  retrieve(id: string, options?: RequestOptions): APIPromise<Event> {
    return this.call("getEvent", { path: { id }, options });
  }
}
