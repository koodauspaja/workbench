/**
 * What the plugin's commands decide about a project's board and its issues:
 * the moves that take a card to `In Progress`, and the label and Issue Type
 * each kind of work pairs with. Pure; the steps read and change GitHub.
 *
 * decisions/053-plugin.md
 */

/**
 * A card of an issue on a board, with the board's `Status` field.
 *
 * decisions/053-plugin.md
 */
export interface Card {
  item: string;
  project: string;
  board: string;
  status: string | null;
  field: string;
  options: { id: string; name: string }[];
}

/**
 * A board's statuses in the order work moves through them, which every
 * project's board shares.
 *
 * decisions/053-plugin.md
 */
export const STATUSES = ["Backlog", "Ready", "In Progress", "In Review", "Done"] as const;

/**
 * The kinds of work, each with the label and the Issue Type that pair with it
 * in every project.
 *
 * decisions/053-plugin.md
 */
export const KINDS = {
  feature: { label: "enhancement", type: "Feature" },
  chore: { label: "chore", type: "Task" },
  bug: { label: "bug", type: "Bug" },
} as const;

/**
 * One kind of work.
 *
 * decisions/053-plugin.md
 */
export type Kind = keyof typeof KINDS;

/**
 * The card a start moves: the issue's only card on a board with `Ready` and
 * `In Progress`; throws when it has none, or more than one, to choose from.
 *
 * decisions/053-plugin.md
 */
export function cardToStart(cards: readonly Card[], issue: number): Card {
  const boards = cards.filter((card) =>
    ["Ready", "In Progress"].every((name) => card.options.some((option) => option.name === name))
  );
  if (boards.length === 1) return boards[0] as Card;
  const which = boards.map((card) => card.board).join(", ");
  throw new Error(
    boards.length === 0
      ? `#${issue} is on no board with Ready and In Progress`
      : `#${issue} is on more than one board: ${which}`
  );
}

/**
 * The statuses a card passes through to reach `In Progress`: through `Ready`,
 * which a human's start puts it in, so the board never shows less than what
 * has started; nothing when it is there; throws when it is already past.
 *
 * decisions/053-plugin.md
 */
export function movesToStart(status: string | null): string[] {
  const at = status === null ? 0 : STATUSES.indexOf(status as (typeof STATUSES)[number]);
  if (at === -1) throw new Error(`the card is in ${status}, which no start moves from`);
  if (at > 2) throw new Error(`the card is already in ${status}, past In Progress`);
  return STATUSES.slice(Math.max(at + 1, 1), 3);
}

/**
 * The id of `status` among a card's options; throws when the board has none.
 *
 * decisions/053-plugin.md
 */
export function optionOf(card: Card, status: string): string {
  const option = card.options.find((candidate) => candidate.name === status);
  if (option === undefined) throw new Error(`the board ${card.board} has no status ${status}`);
  return option.id;
}

/**
 * A branch name in the characters GitHub's and git's tools agree on, never
 * starting with `-`, so it cannot be read as an option; git's own check runs
 * before anything changes.
 *
 * decisions/053-plugin.md
 */
export function isBranchName(name: string): boolean {
  return /^\w[\w./-]*$/.test(name) && !name.includes("..") && !name.endsWith("/");
}
