declare module "markdown-it-task-lists" {
  import type MarkdownIt from "markdown-it";

  type TaskListOptions = {
    /** When false, the checkboxes are disabled and do not edit the note. */
    enabled?: boolean;
  };

  function taskLists(markdown: MarkdownIt, options?: TaskListOptions): void;

  export default taskLists;
}
