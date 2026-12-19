declare module "markdown-it-task-lists" {
  import type MarkdownIt from "markdown-it";

  type TaskListOptions = {
    /** When true, the checkboxes can be clicked. */
    enabled?: boolean;
  };

  function taskLists(markdown: MarkdownIt, options?: TaskListOptions): void;

  export default taskLists;
}
