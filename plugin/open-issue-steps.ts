/**
 * Opens an issue with its kind's label, sets the Issue Type that pairs with
 * it, and sees it onto the board in `Backlog`: the board's own auto-add when it
 * has one, or the repository's one board when it has not. GitHub's CLI is
 * passed in, so the tests need none.
 *
 * decisions/053-plugin.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import { runGh } from "../shared/programs.ts";
import { type Card, KINDS, type Kind, optionOf } from "./board-plan.ts";
import { cardsOf, type Gh, ghText, graphql, repositoryOf, setStatus } from "./github.ts";

/**
 * What the command runs through, passed in for the tests.
 *
 * decisions/053-plugin.md
 */
export interface Deps {
  gh: Gh;
  /** Waits `ms` milliseconds. */
  sleep: (ms: number) => void;
}

/**
 * How to run the command.
 *
 * decisions/053-plugin.md
 */
export const USAGE =
  "Usage: node open-issue.ts <feature|chore|bug> <title> <body-file> [<label>...]";

/**
 * How many times, and how far apart, the issue is looked for on a board: a
 * board's auto-add takes a few seconds.
 *
 * decisions/053-plugin.md
 */
const LOOKS = 5;
const APART_MS = 2000;

/**
 * The boards linked to a repository, each with its `Status` field.
 *
 * decisions/053-plugin.md
 */
const BOARDS_QUERY = `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    projectsV2(first: 10) {
      nodes { id title field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } } }
    }
  }
}`;

/**
 * Adds the issue with node id `content` to the repository's one board, in
 * `Backlog`; throws when the repository has no board, or several to choose
 * from.
 *
 * decisions/053-plugin.md
 */
function addToBoard(gh: Gh, repository: string, content: string): Card {
  const [owner, name] = repository.split("/") as [string, string];
  type Board = {
    id: string;
    title: string;
    field: { id: string; options: Card["options"] } | null;
  };
  const boards = (
    graphql(gh, BOARDS_QUERY, { owner, name }) as {
      repository: { projectsV2: { nodes: Board[] } };
    }
  ).repository.projectsV2.nodes.filter((board) => board.field !== null);
  if (boards.length !== 1) {
    throw new Error(`${repository} has ${boards.length} boards, so the issue was put on none`);
  }
  const board = boards[0] as Board;
  const mutation = `mutation($project: ID!, $content: ID!) {
    addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
  }`;
  const added = graphql(gh, mutation, { project: board.id, content }) as {
    addProjectV2ItemById: { item: { id: string } };
  };
  const field = board.field as NonNullable<Board["field"]>;
  const card: Card = {
    item: added.addProjectV2ItemById.item.id,
    project: board.id,
    board: board.title,
    status: null,
    field: field.id,
    options: field.options,
  };
  setStatus(gh, card, optionOf(card, "Backlog"));
  return { ...card, status: "Backlog" };
}

/**
 * Opens the issue and answers its URL and the board it is on, in its status.
 *
 * decisions/053-plugin.md
 */
export function openIssue(
  deps: Deps,
  output: Output,
  issue: { kind: Kind; title: string; body: string; labels: string[] }
): void {
  const { gh } = deps;
  const repository = repositoryOf(gh);
  const { label, type } = KINDS[issue.kind];
  const labels = [label, ...issue.labels].join(",");
  const create = ["issue", "create", "--repo", repository, "--title", issue.title];
  const url = ghText(gh, [...create, "--body-file", issue.body, "--label", labels]).trim();
  const number = Number(url.split("/").at(-1));
  // `gh issue create` cannot set the Issue Type.
  ghText(gh, ["api", `repos/${repository}/issues/${number}`, "-X", "PATCH", "-f", `type=${type}`]);
  output.out(`Opened ${url} as a ${type}`);
  let found = cardsOf(gh, repository, number);
  for (let look = 1; look < LOOKS && found.cards.length === 0; look++) {
    deps.sleep(APART_MS);
    found = cardsOf(gh, repository, number);
  }
  const card = found.cards[0] ?? addToBoard(gh, repository, found.id);
  output.out(`On ${card.board} in ${card.status ?? "no status"}`);
}

/**
 * The command: arguments in, an exit code out.
 *
 * decisions/053-plugin.md
 */
export function runCommand(argv: readonly string[], deps: Deps, output: Output): number {
  const [kind = "", title = "", body = "", ...labels] = argv.slice(2);
  if (!(kind in KINDS) || title.trim() === "" || body === "") {
    output.err(USAGE);
    return 1;
  }
  try {
    openIssue(deps, output, { kind: kind as Kind, title, body, labels });
    return 0;
  } catch (error) {
    output.err(`Could not open the issue: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * Runs GitHub's CLI from its absolute path, and waits by blocking the thread.
 *
 * decisions/053-plugin.md
 */
export const defaultDeps: Deps = {
  gh: runGh,
  sleep: (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms),
};

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/053-plugin.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, defaultDeps, processOutput()));
}
