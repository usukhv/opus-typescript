import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import { OpusError } from "../errors.js";
import type {
  CreatedWebhookEndpoint,
  TestPingEvent,
  WebhookDelivery,
  WebhookDeliveryListParams,
  WebhookEndpoint,
  WebhookEndpointCreateParams,
  WebhookEndpointListParams,
  WebhookEndpointStats,
  WebhookEndpointStatsParams,
  WebhookEndpointUpdateParams,
  WebhookEvent,
  WebhookSecretRotateParams,
} from "../types.js";
import {
  unwrapWebhook,
  verifyWebhook,
  type HeadersInput,
  type RawBody,
  type VerifyOptions,
  type WebhookSecret,
} from "../webhooks/verify.js";
import { APIResource } from "./resource.js";

export class WebhookEndpoints extends APIResource {
  /**
   * Registers an HTTPS endpoint. The signing secret (`whsec_...`) is in `secret` and is returned only here. The
   * API does not take an Idempotency-Key here, so the SDK retries only a 429.
   */
  create(params: WebhookEndpointCreateParams, options?: RequestOptions): APIPromise<CreatedWebhookEndpoint> {
    return this.call("createWebhookEndpoint", { body: params, options });
  }

  list(params?: WebhookEndpointListParams, options?: RequestOptions): PagePromise<WebhookEndpoint> {
    return this.page("listWebhookEndpoints", { query: params, options });
  }

  /** Changes the given members (URL, event types, filters, description, metadata, API version). */
  update(id: string, params: WebhookEndpointUpdateParams, options?: RequestOptions): APIPromise<WebhookEndpoint> {
    return this.call("updateWebhookEndpoint", { path: { id }, body: params, options });
  }

  /**
   * Issues a new signing secret, returned only here. The replaced secret keeps signing for `overlap_seconds`
   * (default one day), so verify with both until then. Not idempotent: the SDK retries only a 429.
   */
  rotateSecret(
    id: string,
    params?: WebhookSecretRotateParams,
    options?: RequestOptions,
  ): APIPromise<CreatedWebhookEndpoint> {
    return this.call("rotateWebhookEndpointSecret", { path: { id }, body: params ?? {}, options });
  }

  /** The endpoint's deliveries per hour or UTC day (delivered, pending, dead, attempts) with their totals. */
  stats(id: string, params?: WebhookEndpointStatsParams, options?: RequestOptions): APIPromise<WebhookEndpointStats> {
    return this.call("getWebhookEndpointStats", { path: { id }, query: params, options });
  }

  /** Stops deliveries to the endpoint; answers with it as `status: disabled`. */
  disable(id: string, options?: RequestOptions): APIPromise<WebhookEndpoint> {
    return this.call("disableWebhookEndpoint", { path: { id }, options });
  }

  /**
   * Lets a disabled endpoint (`disabled_reason` `requested` or `auto_failing`) receive events again and starts its
   * failure window over. Dead deliveries stay dead: redeliver them.
   */
  enable(id: string, options?: RequestOptions): APIPromise<WebhookEndpoint> {
    return this.call("enableWebhookEndpoint", { path: { id }, options });
  }
}

export class WebhookDeliveries extends APIResource {
  /** Pages delivery attempts, newest first; filter with `status` (`pending`, `delivered`, `dead`). */
  list(params?: WebhookDeliveryListParams, options?: RequestOptions): PagePromise<WebhookDelivery> {
    return this.page("listWebhookDeliveries", { query: params, options });
  }

  /** Queues the same event to the same endpoint again. */
  redeliver(id: string, options?: RequestOptions): APIPromise<WebhookDelivery> {
    return this.call("redeliverWebhookDelivery", { path: { id }, options });
  }
}

export class Webhooks extends APIResource {
  readonly endpoints: WebhookEndpoints;
  readonly deliveries: WebhookDeliveries;
  readonly #secret: WebhookSecret | undefined;

  constructor(transport: Transport, secret: WebhookSecret | undefined) {
    super(transport);
    this.endpoints = new WebhookEndpoints(transport);
    this.deliveries = new WebhookDeliveries(transport);
    this.#secret = secret;
  }

  /** Emits a `test.ping` event to every endpoint subscribed to it, and answers with the event. */
  sendTestEvent(options?: RequestOptions): APIPromise<TestPingEvent> {
    return this.call("sendTestWebhookEvent", { options });
  }

  /**
   * Verifies a delivery's signature and timestamp and returns the event, typed by its `type`. Pass the raw body
   * (`await req.text()`, or `express.raw()`), the request headers, and the endpoint secret unless the client was
   * built with `webhookSecret` (or OPUS_WEBHOOK_SECRET). While a rotated secret overlaps, pass both secrets as
   * an array. Throws `WebhookVerificationError`; answer it with 400.
   */
  async unwrap(
    rawBody: RawBody,
    headers: HeadersInput,
    secret?: WebhookSecret,
    options?: VerifyOptions,
  ): Promise<WebhookEvent> {
    return unwrapWebhook(rawBody, headers, this.secretOr(secret), options);
  }

  /** Like `unwrap` without parsing the body. */
  async verify(rawBody: RawBody, headers: HeadersInput, secret?: WebhookSecret, options?: VerifyOptions): Promise<void> {
    return verifyWebhook(rawBody, headers, this.secretOr(secret), options);
  }

  private secretOr(secret: WebhookSecret | undefined): WebhookSecret {
    const value = secret ?? this.#secret;
    if (!value || value.length === 0) {
      throw new OpusError({ message: "No webhook secret: pass it, or set webhookSecret or OPUS_WEBHOOK_SECRET." });
    }
    return value;
  }
}
