// Mongolian tax receipts (e-barimt) for the organization's sellers, through Buildry's e-barimt operator.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  CreateEbarimtMerchantParams,
  CreateEbarimtMerchantVerificationParams,
  CreateEbarimtReceiptParams,
  EbarimtMerchant,
  EbarimtMerchantListParams,
  EbarimtMerchantVerification,
  EbarimtReceipt,
  EbarimtReceiptListParams,
  EbarimtTaxpayer,
} from "../types.js";
import { APIResource } from "./resource.js";

/**
 * e-barimt: sellers and their KYC check, taxpayer lookups, receipts and voids. A receipt's `lottery` and `qrData` come only in the answer
 * that issued it; show them to the buyer and never store them. Send the same idempotency key on a retry (the SDK
 * keeps one per call): a key never issues a second receipt.
 */
export class Ebarimt extends APIResource {
  /** Registers a seller; it issues once its KYC check passes and it approves Buildry's POS on e-invoice. */
  createMerchant(params: CreateEbarimtMerchantParams, options?: RequestOptions): APIPromise<EbarimtMerchant> {
    return this.call("createEbarimtMerchant", { body: params, options });
  }

  /** Pages the sellers, newest first. */
  listMerchants(params?: EbarimtMerchantListParams, options?: RequestOptions): PagePromise<EbarimtMerchant> {
    return this.page("listEbarimtMerchants", { query: params, options });
  }

  /** One seller (`emr_...`) with its status. */
  retrieveMerchant(id: string, options?: RequestOptions): APIPromise<EbarimtMerchant> {
    return this.call("getEbarimtMerchant", { path: { id }, options });
  }

  /**
   * Starts a seller's KYC check through DAN and returns the sign-in `url` the person who controls the seller's TIN
   * opens. `registration_number` is the company's 7 digit number (organizations only).
   */
  createMerchantVerification(
    id: string,
    params?: CreateEbarimtMerchantVerificationParams,
    options?: RequestOptions,
  ): APIPromise<EbarimtMerchantVerification> {
    return this.call("createEbarimtMerchantVerification", { path: { id }, body: params, options });
  }

  /** Looks an organization up by its 7 digit registration number, or a taxpayer by its TIN. */
  taxpayer(regNo: string, options?: RequestOptions): APIPromise<EbarimtTaxpayer> {
    return this.call("getEbarimtTaxpayer", { path: { reg_no: regNo }, options });
  }

  /** Issues a receipt for an active seller; `status: "unknown"` means repeat with the same idempotency key later. */
  issueReceipt(params: CreateEbarimtReceiptParams, options?: RequestOptions): APIPromise<EbarimtReceipt> {
    return this.call("createEbarimtReceipt", { body: params, options });
  }

  /** Pages the receipts, newest first, without lottery numbers. */
  listReceipts(params?: EbarimtReceiptListParams, options?: RequestOptions): PagePromise<EbarimtReceipt> {
    return this.page("listEbarimtReceipts", { query: params, options });
  }

  /** One receipt (`erc_...`), without its lottery number. */
  retrieveReceipt(id: string, options?: RequestOptions): APIPromise<EbarimtReceipt> {
    return this.call("getEbarimtReceipt", { path: { id }, options });
  }

  /**
   * Voids an issued receipt as a whole. With an agent key this only asks for the void: the receipt stays issued and
   * its `void_request` waits for a person (`pending_approval`), who voids it with their own key or declines it.
   */
  voidReceipt(id: string, options?: RequestOptions): APIPromise<EbarimtReceipt> {
    return this.call("voidEbarimtReceipt", { path: { id }, options });
  }

  /** Declines the void an agent key asked for; the receipt stays issued. */
  cancelVoidRequest(id: string, options?: RequestOptions): APIPromise<EbarimtReceipt> {
    return this.call("cancelEbarimtVoidRequest", { path: { id }, options });
  }
}
