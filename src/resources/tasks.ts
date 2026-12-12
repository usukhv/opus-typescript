// Task board: a workspace's tasks for people and hosted agents, their comments and history, and the board's states.
import type { APIPromise } from "../core/api-promise.js";
import type { PagePromise } from "../core/pagination.js";
import type { RequestOptions } from "../core/transport.js";
import type {
  Task,
  TaskActivity,
  TaskActivityListParams,
  TaskComment,
  TaskCommentCreateParams,
  TaskCommentListParams,
  TaskCreateParams,
  TaskListParams,
  TaskMergeParams,
  TaskState,
  TaskStateCreateParams,
  TaskStateList,
  TaskStateListParams,
  TaskStateUpdateParams,
  TaskUpdateParams,
} from "../types.js";
import { APIResource } from "./resource.js";

export class Tasks extends APIResource {
  /**
   * Creates a task, recorded as created by the key. The state is `state_id`, else the first of `state_category`, else
   * the first `todo` state. A `source` that already has an open task answers that task with `duplicate: true`.
   */
  create(params: TaskCreateParams, options?: RequestOptions): APIPromise<Task> {
    return this.call("createTask", { body: params, options });
  }

  /** Pages the tasks the key sees, newest first; filter by state, assignee, source, parent and `closed`. */
  list(params?: TaskListParams, options?: RequestOptions): PagePromise<Task> {
    return this.page("listTasks", { query: params, options });
  }

  retrieve(id: string, options?: RequestOptions): APIPromise<Task> {
    return this.call("getTask", { path: { id }, options });
  }

  /** Changes the members given (`null` clears one); a done or canceled state closes the task, any other reopens it. */
  update(id: string, params: TaskUpdateParams, options?: RequestOptions): APIPromise<Task> {
    return this.call("updateTask", { path: { id }, body: params, options });
  }

  /** Deletes the task with its comments and history; its subtasks become tasks of their own. A person's key only. */
  delete(id: string, options?: RequestOptions): APIPromise<Task> {
    return this.call("deleteTask", { path: { id }, options });
  }

  /** Merges the task into `into`: it is canceled and closed, its comments, subtasks and merged tasks move. */
  merge(id: string, params: TaskMergeParams, options?: RequestOptions): APIPromise<Task> {
    return this.call("mergeTask", { path: { id }, body: params, options });
  }

  /** Pages the task's comments, oldest first. */
  listComments(id: string, params?: TaskCommentListParams, options?: RequestOptions): PagePromise<TaskComment> {
    return this.page("listTaskComments", { path: { id }, query: params, options });
  }

  /** Comments as the key; mentions are written in the text as `<@usr_...>` and `<@agt_...>`. */
  addComment(id: string, params: TaskCommentCreateParams, options?: RequestOptions): APIPromise<TaskComment> {
    return this.call("addTaskComment", { path: { id }, body: params, options });
  }

  /** Pages the task's append-only history, oldest first: its creation, each change and merges. */
  listActivity(id: string, params?: TaskActivityListParams, options?: RequestOptions): PagePromise<TaskActivity> {
    return this.page("listTaskActivity", { path: { id }, query: params, options });
  }
}

/** The states (columns) of a workspace's task board; only a person's key changes them. */
export class TaskStates extends APIResource {
  /** The board's states in order; `workspace_id` is required for an organization key. */
  list(params?: TaskStateListParams, options?: RequestOptions): APIPromise<TaskStateList> {
    return this.call("listTaskStates", { query: params, options });
  }

  /** Adds a state of a category, after the last one unless `position` is given; names are unique on the board. */
  create(params: TaskStateCreateParams, options?: RequestOptions): APIPromise<TaskState> {
    return this.call("createTaskState", { body: params, options });
  }

  /** Renames a state or moves it (`position`); its category stays. */
  update(id: string, params: TaskStateUpdateParams, options?: RequestOptions): APIPromise<TaskState> {
    return this.call("updateTaskState", { path: { id }, body: params, options });
  }

  /** Deletes a state no task is in; the board keeps at least one state of every category. */
  delete(id: string, options?: RequestOptions): APIPromise<TaskState> {
    return this.call("deleteTaskState", { path: { id }, options });
  }
}
