// The prepaid balance: what is available and reserved, the free tier, the monthly spend limit and the rated usage.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  BillingBalance,
  BillingPayment,
  BillingPaymentListParams,
  BillingSubscription,
  BillingUsageList,
  BillingUsageParams,
  BillingWorkspaceSpendLimit,
  SetBillingSpendLimitParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/**
 * The organization's prepaid balance. A send that costs money and does not fit is refused with a
 * `PaymentRequiredError` (402: `insufficient_balance`, `spend_limit_reached`, `billing_account_required`).
 */
export class Billing extends APIResource {
  /** The balance: available, reserved and spendable money, this month's free tier and the spend limit. */
  balance(options?: RequestOptions): APIPromise<BillingBalance> {
    return this.call("getBillingBalance", { options });
  }

  /** The rated usage per UTC day, meter and dimension, with the free tier and the cost. Always one page. */
  usage(params?: BillingUsageParams, options?: RequestOptions): APIPromise<BillingUsageList> {
    return this.call("listBillingUsage", { query: params, options });
  }

  /** Sets the monthly spend limit in minor units of the account's currency, or removes it with `null`. */
  setSpendLimit(params: SetBillingSpendLimitParams, options?: RequestOptions): APIPromise<BillingBalance> {
    return this.call("setBillingSpendLimit", { body: params, options });
  }

  /** The monthly spend limit of a workspace (`ws_...`) and what its sends took this month. */
  workspaceSpendLimit(workspaceId: string, options?: RequestOptions): APIPromise<BillingWorkspaceSpendLimit> {
    return this.call("getBillingWorkspaceSpendLimit", { path: { id: workspaceId }, options });
  }

  /** Sets a workspace's own monthly spend limit in minor units, or removes it with `null`. */
  setWorkspaceSpendLimit(
    workspaceId: string,
    params: SetBillingSpendLimitParams,
    options?: RequestOptions,
  ): APIPromise<BillingWorkspaceSpendLimit> {
    return this.call("setBillingWorkspaceSpendLimit", { path: { id: workspaceId }, body: params, options });
  }

  /** Pages the payments into the balance, newest first: console top-ups (Stripe, Wire) and auto-recharges. */
  listPayments(params?: BillingPaymentListParams, options?: RequestOptions): PagePromise<BillingPayment> {
    return this.page("listBillingPayments", { query: params, options });
  }

  /** One payment (`pay_...`) with its status. */
  retrievePayment(id: string, options?: RequestOptions): APIPromise<BillingPayment> {
    return this.call("getBillingPayment", { path: { id }, options });
  }

  /**
   * The monthly plan: its status (`none` without one), price and included credit, the current period, `paid_until`
   * and whether it is set to end. Plans are started and ended in the console.
   */
  subscription(options?: RequestOptions): APIPromise<BillingSubscription> {
    return this.call("getBillingSubscription", { options });
  }
}
