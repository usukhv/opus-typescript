// The platform-core resources: the calling key, workspaces, API keys, the audit log, the request log and usage.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  ApiKey,
  ApiKeyCreateParams,
  ApiKeyListParams,
  ApiKeyPresetList,
  AuditEntry,
  AuditListParams,
  CreatedApiKey,
  LoggedRequest,
  Me,
  RequestListParams,
  UsageParams,
  UsageTotalList,
  Workspace,
  WorkspaceCreateParams,
  WorkspaceListParams,
  WorkspaceUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class MeResource extends APIResource {
  /** The organization, what the calling key may do and today's usage. Call it first to check a key. */
  retrieve(options?: RequestOptions): APIPromise<Me> {
    return this.call("getMe", { options });
  }
}

export class Workspaces extends APIResource {
  /** Creates a workspace for one of your customers; `external_id` must be unique in the organization. */
  create(params: WorkspaceCreateParams, options?: RequestOptions): APIPromise<Workspace> {
    return this.call("createWorkspace", { body: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Workspace> {
    return this.call("getWorkspace", { path: { id }, options });
  }

  /** Sets the workspace's `outcome_rules` (hours, no defaults; `null` turns them off). */
  update(id: string, params: WorkspaceUpdateParams, options?: RequestOptions): APIPromise<Workspace> {
    return this.call("updateWorkspace", { path: { id }, body: params, options });
  }

  list(params?: WorkspaceListParams, options?: RequestOptions): PagePromise<Workspace> {
    return this.page("listWorkspaces", { query: params, options });
  }
}

export class ApiKeys extends APIResource {
  /**
   * Creates a key. The full key is in `key` and is never shown again. The API does not take an Idempotency-Key
   * here (the answer holds a secret), so the SDK retries only a 429.
   */
  create(params: ApiKeyCreateParams, options?: RequestOptions): APIPromise<CreatedApiKey> {
    return this.call("createApiKey", { body: params, options });
  }

  list(params?: ApiKeyListParams, options?: RequestOptions): PagePromise<ApiKey> {
    return this.page("listApiKeys", { query: params, options });
  }

  /** The named presets `create` takes in `preset` (read_only, triage, responder, marketer), in one page. */
  presets(options?: RequestOptions): APIPromise<ApiKeyPresetList> {
    return this.call("listApiKeyPresets", { options });
  }

  /** Revokes a key at once; answers with the key as `status: revoked`. */
  revoke(id: string, options?: RequestOptions): APIPromise<ApiKey> {
    return this.call("revokeApiKey", { path: { id }, options });
  }
}

export class Audit extends APIResource {
  /** Pages the audit log, newest first; `action` keeps one kind of entry, such as `api_key.created`. */
  list(params?: AuditListParams, options?: RequestOptions): PagePromise<AuditEntry> {
    return this.page("listAuditEntries", { query: params, options });
  }
}

export class Requests extends APIResource {
  /** Pages the request log of the last 30 days, newest first. */
  list(params?: RequestListParams, options?: RequestOptions): PagePromise<LoggedRequest> {
    return this.page("listRequests", { query: params, options });
  }

  /** One logged request by its id, the `X-Request-Id` of the response. */
  retrieve(id: string, options?: RequestOptions): APIPromise<LoggedRequest> {
    return this.call("getRequest", { path: { id }, options });
  }
}

export class Usage extends APIResource {
  /** Usage totals over a range of UTC days, grouped by `day` (default), `kind` or `channel`. Always one page. */
  retrieve(params?: UsageParams, options?: RequestOptions): APIPromise<UsageTotalList> {
    return this.call("getUsage", { query: params, options });
  }
}
