// Approvals: what waits for a person (an agent's draft, a broadcast, an e-barimt void) in one list.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type { Approval, ApprovalApproveParams, ApprovalListParams, ApprovalRejectParams } from "../types.js";
import { APIResource } from "./resource.js";

export class Approvals extends APIResource {
  /** Pages the approvals, newest first; filter with `status`, `kind`, `workspace_id`, `agent_id` and `conversation_id`. */
  list(params?: ApprovalListParams, options?: RequestOptions): PagePromise<Approval> {
    return this.page("listApprovals", { query: params, options });
  }

  /** One approval with its proposal: the draft's text, the broadcast's audience or the receipt to void. */
  retrieve(id: string, options?: RequestOptions): APIPromise<Approval> {
    return this.call("getApproval", { path: { id }, options });
  }

  /**
   * Approves what the approval stands for, as its own route would: a draft is sent (`edited_text` replaces its text),
   * a broadcast is scheduled, a receipt is voided. Only a person's key decides, never the one that asked.
   */
  approve(id: string, params?: ApprovalApproveParams, options?: RequestOptions): APIPromise<Approval> {
    return this.call("approveApproval", { path: { id }, body: params ?? {}, options });
  }

  /** Rejects it: the draft is discarded, the broadcast canceled, the void request refused; `note` says why. */
  reject(id: string, params?: ApprovalRejectParams, options?: RequestOptions): APIPromise<Approval> {
    return this.call("rejectApproval", { path: { id }, body: params ?? {}, options });
  }
}
