/**
 * What a new project's repository and board are set to, and what of it an
 * existing one lacks. Pure; the steps read and change GitHub.
 *
 * decisions/073-new-project-github.md
 */

import { sameName } from "./board-plan.ts";

/**
 * The repository's settings: no wiki, squash and rebase merges only, the
 * squashed commit titled by its pull request, merged branches deleted.
 *
 * decisions/073-new-project-github.md
 */
export const REPOSITORY_SETTINGS = {
  has_wiki: false,
  allow_merge_commit: false,
  allow_squash_merge: true,
  allow_rebase_merge: true,
  delete_branch_on_merge: true,
  squash_merge_commit_title: "PR_TITLE",
  squash_merge_commit_message: "COMMIT_MESSAGES",
} as const;

/**
 * The settings `current` holds otherwise than `REPOSITORY_SETTINGS`.
 *
 * decisions/073-new-project-github.md
 */
export function settingsToChange(
  current: Record<string, unknown>
): Partial<typeof REPOSITORY_SETTINGS> {
  const differ = (name: string) =>
    current[name] !== (REPOSITORY_SETTINGS as Record<string, unknown>)[name];
  // GitHub checks a squash title and message as a pair, so both go when either differs.
  const squash = differ("squash_merge_commit_title") || differ("squash_merge_commit_message");
  return Object.fromEntries(
    Object.entries(REPOSITORY_SETTINGS).filter(
      ([name]) => differ(name) || (squash && name.startsWith("squash_merge_commit_"))
    )
  );
}

/**
 * The labels each kind of work carries.
 *
 * decisions/073-new-project-github.md
 */
export const LABELS = [
  { name: "enhancement", color: "a2eeef", description: "New feature or request" },
  {
    name: "chore",
    color: "c5def5",
    description: "Setup, tooling, dependencies and other non-feature work",
  },
  { name: "bug", color: "d73a4a", description: "Something isn't working" },
] as const;

/**
 * The labels of `LABELS` that `existing` lacks, matched without case as GitHub
 * matches them.
 *
 * decisions/073-new-project-github.md
 */
export function labelsToCreate(existing: readonly string[]): (typeof LABELS)[number][] {
  return LABELS.filter((label) => !existing.some((name) => sameName(name, label.name)));
}

/**
 * The board's statuses, in the order work moves through them.
 *
 * decisions/073-new-project-github.md
 */
export const STATUS_OPTIONS = [
  { name: "Backlog", color: "GRAY", description: "Ideas and work not yet agreed" },
  { name: "Ready", color: "BLUE", description: "Agreed, and a human has authorised the start" },
  { name: "In Progress", color: "YELLOW", description: "Being implemented on a branch" },
  { name: "In Review", color: "PURPLE", description: "Pull request open, under review" },
  { name: "Done", color: "GREEN", description: "Merged to main, or closed without a merge" },
] as const;

/**
 * Whether a board's statuses are still the three GitHub gives a new board.
 * Only such statuses are replaced; changed ones hold someone's choice.
 *
 * decisions/073-new-project-github.md
 */
export function hasDefaultStatuses(options: readonly { name: string }[]): boolean {
  const defaults = ["Todo", "In Progress", "Done"];
  return (
    options.length === defaults.length &&
    options.every((option, index) => option.name === defaults[index])
  );
}

/**
 * Whether a board's views are still GitHub's one `View 1`. Only such a view is
 * renamed; changed views hold someone's choice.
 *
 * decisions/073-new-project-github.md
 */
export function hasDefaultViews(views: readonly { name: string }[]): boolean {
  return views.length === 1 && views[0]?.name === "View 1";
}

/**
 * The statuses of `STATUS_OPTIONS` a board's options lack, matched without case.
 *
 * decisions/073-new-project-github.md
 */
export function missingStatuses(options: readonly { name: string }[]): string[] {
  return STATUS_OPTIONS.filter(
    (status) => !options.some((option) => sameName(option.name, status.name))
  ).map((status) => status.name);
}

/**
 * The options to give a board's `Status` field, which has
 * `current`: the five statuses, each keeping the id of the option it replaces,
 * so a workflow pointing at it still does; GitHub's first status becomes `Backlog`.
 *
 * decisions/073-new-project-github.md
 */
export function statusOptions(
  current: readonly { id: string; name: string }[]
): { id?: string; name: string; color: string; description: string }[] {
  const idOf = (names: string[]) =>
    current.find((option) => names.some((name) => sameName(option.name, name)))?.id;
  return STATUS_OPTIONS.map((option) => {
    const id = idOf(option.name === "Backlog" ? ["Backlog", "Todo"] : [option.name]);
    return id === undefined ? { ...option } : { id, ...option };
  });
}

/**
 * The default branch's ruleset: no deletion or force push, linear history,
 * and a pull request with its conversations resolved and no approval
 * required, merged by squash or rebase. Required checks come once they report.
 *
 * decisions/073-new-project-github.md
 */
export const RULESET = {
  name: "main",
  target: "branch",
  enforcement: "active",
  conditions: { ref_name: { include: ["~DEFAULT_BRANCH"], exclude: [] } },
  bypass_actors: [],
  rules: [
    { type: "deletion" },
    { type: "non_fast_forward" },
    { type: "required_linear_history" },
    {
      type: "pull_request",
      parameters: {
        required_approving_review_count: 0,
        dismiss_stale_reviews_on_push: true,
        require_code_owner_review: false,
        require_last_push_approval: false,
        required_review_thread_resolution: true,
        allowed_merge_methods: ["squash", "rebase"],
      },
    },
  ],
} as const;

/**
 * The repository variables naming who may run the workflows.
 *
 * decisions/073-new-project-github.md
 */
export const WORKFLOW_VARIABLES = ["OWNER_USERNAME", "COLLABORATOR_USERNAME"] as const;
