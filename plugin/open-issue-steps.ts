/**
 * Opens an issue with its kind's label and the Issue Type that pairs with it,
 * and sees it onto a board in `Backlog`, by the board's auto-add or onto the
 * repository's one board. GitHub's CLI is passed in, for the tests.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import { runGh } from "../shared/programs.ts";
import { type Card, KINDS, type Kind, optionOf } from "./board-plan.ts";
import {
  cardsOf,
  type Gh,
  ghText,
  graphql,
  printable,
  printableOptions,
  repositoryOf,
  setStatus,
} from "./github.ts";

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
    projectsV2(first: 20) {
      pageInfo { hasNextPage }
      nodes { id title field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } } }
    }
  }
}`;

/**
 * A board linked to the repository, with its `Status` field.
 *
 * decisions/061-plugin-anywhere.md
 */
type Board = { id: string; title: string; field: { id: string; options: Card["options"] } };

/**
 * The repository's boards that have a `Status` field; throws when there are
 * more than one read holds.
 *
 * decisions/053-plugin.md
 * decisions/061-plugin-anywhere.md
 */
function boardsOf(gh: Gh, repository: string): Board[] {
  const [owner, name] = repository.split("/") as [string, string];
  type Node = Omit<Board, "field"> & { field: Board["field"] | null };
  const { pageInfo, nodes } = (
    graphql(gh, BOARDS_QUERY, { owner, name }) as {
      repository: { projectsV2: { pageInfo: { hasNextPage: boolean }; nodes: Node[] } };
    }
  ).repository.projectsV2;
  if (pageInfo.hasNextPage) throw new Error(`${repository} has more boards than one read holds`);
  return nodes.filter((board): board is Board => board.field !== null);
}

/**
 * Adds the issue with node id `content` to the repository's one board in
 * `boards`; throws when there are several to choose from.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 */
function addToBoard(gh: Gh, repository: string, boards: Board[], content: string): Card {
  if (boards.length !== 1) {
    throw new Error(`${repository} has ${boards.length} boards, so the issue was put on none`);
  }
  const board = boards[0] as Board;
  const { field } = board;
  // Refused before the card is added, so a refusal leaves the board as it was.
  if (!field.options.some((option) => option.name === "Backlog")) {
    const title = printable(board.title);
    throw new Error(`the board ${title} has no status Backlog, so the issue was put on none`);
  }
  const mutation = `mutation($project: ID!, $content: ID!) {
    addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } }
  }`;
  const added = graphql(gh, mutation, { project: board.id, content }) as {
    addProjectV2ItemById: { item: { id: string } };
  };
  return {
    item: added.addProjectV2ItemById.item.id,
    project: board.id,
    board: printable(board.title),
    status: null,
    field: field.id,
    options: printableOptions(field.options),
  };
}

/**
 * The card, put in `Backlog` when nothing gave it a status and its board has
 * that status; a board without one keeps its own workflow.
 *
 * decisions/053-plugin.md
 */
function inBacklog(gh: Gh, card: Card): Card {
  if (card.status !== null || !card.options.some((option) => option.name === "Backlog")) {
    return card;
  }
  return toBacklog(gh, card);
}

/**
 * The card, put in `Backlog`, which its board has.
 *
 * decisions/053-plugin.md
 */
function toBacklog(gh: Gh, card: Card): Card {
  setStatus(gh, card, optionOf(card, "Backlog"));
  return { ...card, status: "Backlog" };
}

/**
 * A failure after the issue was opened, which says so, so that it is not
 * opened again.
 *
 * decisions/053-plugin.md
 */
class OpenedError extends Error {}

/**
 * What the repository can take of the labels and the Issue Type asked for:
 * those it has, those it lacks, and why it cannot take the type when it
 * cannot. GitHub compares label names without case.
 *
 * decisions/061-plugin-anywhere.md
 */
function available(gh: Gh, repository: string, labels: string[], type: string) {
  const names = (path: string) =>
    ghText(gh, ["api", "--paginate", path, "--jq", ".[].name"])
      .split("\n")
      .filter((name) => name !== "");
  const have = new Set(names(`repos/${repository}/labels`).map((name) => name.toLowerCase()));
  const kept = labels.filter((name) => have.has(name.toLowerCase()));
  const missing = labels.filter((name) => !have.has(name.toLowerCase()));
  const owner = ghText(gh, ["api", `repos/${repository}`, "--jq", ".owner.type"]).trim();
  if (owner !== "Organization") {
    const why = "Issue Types are an organisation's, and this repository's owner is a person";
    return { labels: kept, missing, type: null, why };
  }
  const types = names(`orgs/${repository.split("/")[0]}/issue-types`);
  const why = `the organisation has no Issue Type ${type}`;
  return { labels: kept, missing, type: types.includes(type) ? type : null, why };
}

/**
 * Opens the issue and answers its URL and the board it is on, in its status.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 */
export function openIssue(
  deps: Deps,
  output: Output,
  issue: { kind: Kind; title: string; body: string; labels: string[] }
): void {
  const { gh } = deps;
  const repository = repositoryOf(gh);
  const { label, type } = KINDS[issue.kind];
  // Read before the issue is opened, so a failure here leaves nothing to finish.
  const can = available(gh, repository, [label, ...issue.labels], type);
  const boards = boardsOf(gh, repository);
  const create = ["issue", "create", "--repo", repository, "--title", issue.title];
  const labels = can.labels.length > 0 ? ["--label", can.labels.join(",")] : [];
  let url: string;
  try {
    url = ghText(gh, [...create, "--body-file", issue.body, ...labels]).trim();
  } catch (error) {
    const { message } = error as Error;
    throw new Error(
      `${message}; GitHub may have opened it all the same, so look before trying again`
    );
  }
  try {
    const number = Number(/\/issues\/(\d+)$/.exec(url)?.[1] ?? Number.NaN);
    if (Number.isNaN(number)) throw new Error("GitHub's CLI answered no issue's address");
    if (can.type === null) {
      output.out(`Opened ${url}`);
      output.out(`Without the Issue Type ${type}: ${can.why}`);
    } else {
      // `gh issue create` cannot set the Issue Type.
      const path = `repos/${repository}/issues/${number}`;
      ghText(gh, ["api", path, "-X", "PATCH", "-f", `type=${can.type}`]);
      output.out(`Opened ${url} as a ${can.type}`);
    }
    for (const name of can.missing) {
      output.out(`Without the label ${name}: the repository has no such label`);
    }
    if (boards.length === 0) {
      output.out("On no board: the repository has none with a Status field");
      return;
    }
    let found = cardsOf(gh, repository, number);
    for (let look = 1; look < LOOKS && found.cards.length === 0; look++) {
      deps.sleep(APART_MS);
      found = cardsOf(gh, repository, number);
    }
    // A card this command added met no board workflow, so it goes to `Backlog` or fails.
    const cards =
      found.cards.length > 0
        ? found.cards.map((each) => inBacklog(gh, each))
        : [toBacklog(gh, addToBoard(gh, repository, boards, found.id))];
    for (const card of cards) {
      output.out(`On ${card.board} in ${card.status ?? "no status"}`);
    }
  } catch (error) {
    const message = `Opened ${url}, but ${(error as Error).message}; finish it there, and do not open it again`;
    throw new OpenedError(message);
  }
}

/**
 * The command: arguments in, an exit code out.
 *
 * decisions/053-plugin.md
 */
export function runCommand(argv: readonly string[], deps: Deps, output: Output): number {
  const [kind = "", title = "", body = "", ...labels] = argv.slice(2);
  // Only a Markdown body is sent, so a key or a settings file cannot be published as one.
  if (!Object.hasOwn(KINDS, kind) || title.trim() === "" || !/\.md$/i.test(body)) {
    output.err(USAGE);
    return 1;
  }
  try {
    openIssue(deps, output, { kind: kind as Kind, title, body, labels });
    return 0;
  } catch (error) {
    const { message } = error as Error;
    output.err(error instanceof OpenedError ? message : `Could not open the issue: ${message}`);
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
