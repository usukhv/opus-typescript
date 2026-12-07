// Publishing and engagement: posts and the comments under them.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import { pollUntil, type WaitOptions } from "../core/poll.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Comment,
  CommentListParams,
  CommentTextParams,
  Message,
  Post,
  PostCreateParams,
  PostGroup,
  PostListParams,
  PostUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

/** Statuses after which a post no longer changes by itself. An unknown (newer) status keeps the wait going. */
const FINAL_POST_STATUSES: ReadonlySet<string> = new Set(["published", "failed", "deleted"]);

export class Posts extends APIResource {
  /**
   * Creates one post per account in `account_ids`, published now or at `scheduled_at`. Resolves with the
   * `post_group` the API answered (`202`): its posts are `scheduled` and are published in the background.
   * Follow each with `waitFor`, `retrieve` or the `post.published` and `post.failed` webhooks.
   */
  create(params: PostCreateParams, options?: RequestOptions): APIPromise<PostGroup> {
    return this.call("createPost", { body: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Post> {
    return this.call("getPost", { path: { id }, options });
  }

  /** Pages the posts; filter with `workspace_id`, `account_id` and `status`. */
  list(params?: PostListParams, options?: RequestOptions): PagePromise<Post> {
    return this.page("listPosts", { query: params, options });
  }

  update(id: string, params: PostUpdateParams, options?: RequestOptions): APIPromise<Post> {
    return this.call("updatePost", { path: { id }, body: params, options });
  }

  /** Cancels a scheduled post or removes a published one; answers with the post as `status: deleted`. */
  delete(id: string, options?: RequestOptions): APIPromise<Post> {
    return this.call("deletePost", { path: { id }, options });
  }

  /**
   * Polls the post until it is `published`, `failed` or `deleted`. A failed post is returned, not thrown: check
   * `status` and `last_error`. A post scheduled for later stays `scheduled` until its time, so set `timeout`
   * accordingly; rejects with `OpusWaitTimeoutError` when it runs out. `initial` is the post as already known
   * (one of `create`'s `posts`), to skip the first request.
   */
  waitFor(id: string, wait: WaitOptions<Post> = {}, initial?: Post): Promise<Post> {
    return pollUntil(
      {
        load: (options) => this.retrieve(id, options),
        done: (post) => FINAL_POST_STATUSES.has(post.status),
        describe: (post) => `post ${id} (status ${post.status})`,
        initial,
      },
      wait,
    );
  }
}

export class Comments extends APIResource {
  /** Pages the comments; filter with `workspace_id`, `account_id`, `post_provider_id` and `include_hidden`. */
  list(params?: CommentListParams, options?: RequestOptions): PagePromise<Comment> {
    return this.page("listComments", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Comment> {
    return this.call("getComment", { path: { id }, options });
  }

  /** Answers the comment in public, as the connected account; resolves with the new reply. */
  reply(id: string, params: CommentTextParams, options?: RequestOptions): APIPromise<Comment> {
    return this.call("replyToComment", { path: { id }, body: params, options });
  }

  /** Answers the commenter in a private message; resolves with that message. */
  privateReply(id: string, params: CommentTextParams, options?: RequestOptions): APIPromise<Message> {
    return this.call("sendPrivateReply", { path: { id }, body: params, options });
  }

  hide(id: string, options?: RequestOptions): APIPromise<Comment> {
    return this.call("hideComment", { path: { id }, options });
  }

  unhide(id: string, options?: RequestOptions): APIPromise<Comment> {
    return this.call("unhideComment", { path: { id }, options });
  }

  /** Deletes the comment on the platform; answers with it and its `deleted_at`. */
  delete(id: string, options?: RequestOptions): APIPromise<Comment> {
    return this.call("deleteComment", { path: { id }, options });
  }
}
