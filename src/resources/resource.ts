import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { QueryValue, RequestOptions, Transport } from "../core/transport.js";
import { operations, type OperationId } from "../generated/operations.js";

/** Values for the `{name}` placeholders of an operation's path. */
type PathParams = Record<string, string>;

interface Call {
  path?: PathParams;
  query?: object | undefined;
  body?: unknown;
  options?: RequestOptions | undefined;
}

function fillPath(template: string, params: PathParams = {}): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    if (typeof value !== "string" || value === "") throw new TypeError(`A non-empty ${name} is required.`);
    // A dot segment would be resolved by URL parsing and reach another path.
    if (/^\.+$/.test(value)) throw new TypeError(`${name} cannot be a dot segment.`);
    return encodeURIComponent(value);
  });
}

/** A namespace of the client. Method, path and idempotency come from the generated operation map. */
export abstract class APIResource {
  protected readonly transport: Transport;

  constructor(transport: Transport) {
    this.transport = transport;
  }

  private build(id: OperationId, call: Call) {
    const op = operations[id];
    return {
      method: op.method,
      path: fillPath(op.path, call.path),
      query: call.query as Record<string, QueryValue> | undefined,
      body: call.body,
      idempotencyKey: op.idempotencyKey,
      options: call.options,
    };
  }

  protected call<T>(id: OperationId, call: Call = {}): APIPromise<T> {
    return this.transport.request<T>(this.build(id, call));
  }

  protected page<T>(id: OperationId, call: Call = {}): PagePromise<T> {
    return this.transport.list<T>(this.build(id, call));
  }
}
