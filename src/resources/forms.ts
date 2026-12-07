// Chat forms: forms, surveys and quizzes asked in a conversation one question per message, their sessions and
// responses.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Form,
  FormCreateParams,
  FormListParams,
  FormResponse,
  FormResponseListParams,
  FormSession,
  FormSessionStartParams,
  FormTestParams,
  FormTestResult,
  FormUpdateParams,
  FormVersion,
  FormVersionListParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class Forms extends APIResource {
  /**
   * Creates a draft form (`form`, `survey` or `quiz`). A question a channel in `channels` cannot show is refused
   * with `not_supported` and a hint. Publish it before starting sessions.
   */
  create(params: FormCreateParams, options?: RequestOptions): APIPromise<Form> {
    return this.call("createForm", { body: params, options });
  }

  /** Pages the forms, newest first; filter with `status` and `kind`. */
  list(params?: FormListParams, options?: RequestOptions): PagePromise<Form> {
    return this.page("listForms", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Form> {
    return this.call("getForm", { path: { id }, options });
  }

  /** Changes the members sent; a change of the definition saves a new version, asked once published. */
  update(id: string, params: FormUpdateParams, options?: RequestOptions): APIPromise<Form> {
    return this.call("updateForm", { path: { id }, body: params, options });
  }

  /** Archives the form: no new session starts; the responses stay. */
  archive(id: string, options?: RequestOptions): APIPromise<Form> {
    return this.call("archiveForm", { path: { id }, options });
  }

  /** Makes the newest version the one new sessions ask. */
  publish(id: string, options?: RequestOptions): APIPromise<Form> {
    return this.call("publishForm", { path: { id }, options });
  }

  /** Pages the form's saved versions, newest first. */
  listVersions(id: string, params?: FormVersionListParams, options?: RequestOptions): PagePromise<FormVersion> {
    return this.page("listFormVersions", { path: { id }, query: params, options });
  }

  /** Runs the form on a channel with made-up answers, sending nothing. */
  test(id: string, params: FormTestParams, options?: RequestOptions): APIPromise<FormTestResult> {
    return this.call("testForm", { path: { id }, body: params, options });
  }

  /**
   * Starts a session of the published form in `conversation` (or to `to` on `channel`) and sends its first
   * question, under the same rules as sending a message.
   */
  startSession(id: string, params: FormSessionStartParams, options?: RequestOptions): APIPromise<FormSession> {
    return this.call("startFormSession", { path: { id }, body: params, options });
  }
}

export class FormSessions extends APIResource {
  retrieve(id: string, options?: RequestOptions): APIPromise<FormSession> {
    return this.call("getFormSession", { path: { id }, options });
  }

  /** Ends an active session; nothing is sent. */
  cancel(id: string, options?: RequestOptions): APIPromise<FormSession> {
    return this.call("cancelFormSession", { path: { id }, options });
  }
}

export class FormResponses extends APIResource {
  /** Pages the responses, newest first; filter with `form`, `contact`, `since` and `until`. */
  list(params?: FormResponseListParams, options?: RequestOptions): PagePromise<FormResponse> {
    return this.page("listFormResponses", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<FormResponse> {
    return this.call("getFormResponse", { path: { id }, options });
  }
}
