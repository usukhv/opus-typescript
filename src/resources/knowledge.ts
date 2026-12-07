// Knowledge bases: your documents, indexed and searched by words and meaning with citations.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions, Transport } from "../core/transport.js";
import type {
  KnowledgeBase,
  KnowledgeBaseCreateParams,
  KnowledgeBaseListParams,
  KnowledgeBaseUpdateParams,
  KnowledgeDocument,
  KnowledgeDocumentCreateParams,
  KnowledgeDocumentListParams,
  KnowledgeSearchParams,
  KnowledgeSearchResult,
} from "../types.js";
import { APIResource } from "./resource.js";

export class KnowledgeBases extends APIResource {
  /** Creates a knowledge base; `503 service_not_available` until `knowledge_chunk` is priced. */
  create(params: KnowledgeBaseCreateParams, options?: RequestOptions): APIPromise<KnowledgeBase> {
    return this.call("createKnowledgeBase", { body: params, options });
  }

  /** Pages the knowledge bases, newest first. */
  list(params?: KnowledgeBaseListParams, options?: RequestOptions): PagePromise<KnowledgeBase> {
    return this.page("listKnowledgeBases", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<KnowledgeBase> {
    return this.call("getKnowledgeBase", { path: { id }, options });
  }

  /** Changes the name, the description or the metadata (merged). */
  update(id: string, params: KnowledgeBaseUpdateParams, options?: RequestOptions): APIPromise<KnowledgeBase> {
    return this.call("updateKnowledgeBase", { path: { id }, body: params, options });
  }

  /** Deletes the base with all its documents and chunks. */
  delete(id: string, options?: RequestOptions): APIPromise<KnowledgeBase> {
    return this.call("deleteKnowledgeBase", { path: { id }, options });
  }

  /** Finds the chunks that answer `query`, with citations; `mode` is `hybrid`, `keyword` or `semantic`. */
  search(id: string, params: KnowledgeSearchParams, options?: RequestOptions): APIPromise<KnowledgeSearchResult> {
    return this.call("searchKnowledgeBase", { path: { id }, body: params, options });
  }
}

export class KnowledgeDocuments extends APIResource {
  /** Adds a document (`text`, `content_base64` or `url`) and queues its index; it answers `queued`. */
  create(baseId: string, params: KnowledgeDocumentCreateParams, options?: RequestOptions): APIPromise<KnowledgeDocument> {
    return this.call("createKnowledgeDocument", { path: { id: baseId }, body: params, options });
  }

  /** Pages the base's documents, newest first; filter with `status`. */
  list(baseId: string, params?: KnowledgeDocumentListParams, options?: RequestOptions): PagePromise<KnowledgeDocument> {
    return this.page("listKnowledgeDocuments", { path: { id: baseId }, query: params, options });
  }

  retrieve(baseId: string, documentId: string, options?: RequestOptions): APIPromise<KnowledgeDocument> {
    return this.call("getKnowledgeDocument", { path: { id: baseId, document_id: documentId }, options });
  }

  /** Queues the document's index again; a URL is fetched again. */
  reindex(baseId: string, documentId: string, options?: RequestOptions): APIPromise<KnowledgeDocument> {
    return this.call("reindexKnowledgeDocument", { path: { id: baseId, document_id: documentId }, options });
  }

  /** Deletes the document with its chunks. */
  delete(baseId: string, documentId: string, options?: RequestOptions): APIPromise<KnowledgeDocument> {
    return this.call("deleteKnowledgeDocument", { path: { id: baseId, document_id: documentId }, options });
  }
}

/** `opus.knowledge`: the knowledge bases and their documents. */
export class Knowledge {
  readonly bases: KnowledgeBases;
  readonly documents: KnowledgeDocuments;

  constructor(transport: Transport) {
    this.bases = new KnowledgeBases(transport);
    this.documents = new KnowledgeDocuments(transport);
  }
}
