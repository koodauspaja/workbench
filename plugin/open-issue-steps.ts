/**
 * Opens an issue with its kind's label and the Issue Type that pairs with it,
 * and sees it onto a board in `Backlog`, by the board's auto-add or onto the
 * repository's one board. GitHub's CLI is passed in, for the tests.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 * decisions/070-plugin-follow-ups.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import { runGh } from "../shared/programs.ts";
import { type Card, hasStatus, KINDS, type Kind, optionOf, sameName } from "./board-plan.ts";
import {
  cardsOf,
  type Gh,
  ghText,
  graphql,
  lacksProjectScope,
  NO_PROJECT_SCOPE,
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
 * How many times the issue is looked for when no board is linked: a board not
 * linked can still auto-add, but most such repositories have none, and the
 * output says "on no board", so a later auto-add shows on the board itself.
 *
 * decisions/061-plugin-anywhere.md
 */
const UNLINKED_LOOKS = 2;

/**
 * The boards linked to a repository, each with its `Status` field.
 *
 * decisions/053-plugin.md
 */
const BOARDS_QUERY = `query($owner: String!, $name: String!) {
  repository(owner: $owner, name: $name) {
    projectsV2(first: 100) {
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
 * Adds the issue with node id `content` to `board`, which has `Backlog`.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 */
function addToBoard(gh: Gh, board: Board, content: string): Card {
  const { field } = board;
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
 * decisions/061-plugin-anywhere.md
 */
function inBacklog(gh: Gh, card: Card): Card {
  if (card.status !== null || !hasStatus(card.options, "Backlog")) {
    return card;
  }
  // Written without a fresh read: it is the moment after the issue opens, and
  // GitHub has no conditional update of a field to make one count.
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
 * decisions/070-plugin-follow-ups.md
 */
function available(gh: Gh, repository: string, labels: string[], type: string) {
  const names = (path: string, jq = ".[].name") =>
    ghText(gh, ["api", "--paginate", path, "--jq", jq])
      .split("\n")
      .filter((name) => name !== "");
  const have = new Set(names(`repos/${repository}/labels`).map((name) => name.toLowerCase()));
  const kept = labels.filter((name) => have.has(name.toLowerCase()));
  const missing = labels.filter((name) => !have.has(name.toLowerCase()));
  const owner = ghText(gh, ["api", `repos/${repository}`, "--jq", ".owner.type"]).trim();
  if (owner !== "Organization") {
    const why = "Issue Types are an organisation's, and this repository's owner is a person";
    return { labels: kept, missing, type: null, why, unread: false };
  }
  let types: string[];
  try {
    // A type the organisation turned off cannot be set, so it counts as missing.
    const enabled = ".[] | select(.is_enabled != false) | .name";
    types = names(`orgs/${repository.split("/")[0]}/issue-types`, enabled);
  } catch (error) {
    // Only GitHub saying the token may not see them; any other failure stops before opening.
    const { message } = error as Error;
    if (!/HTTP 404/.test(message) && !deniedToToken(message)) throw error;
    // Setting a type needs less access than listing them, so it is still tried.
    const why = `the organisation's Issue Types could not be read: ${printable(message)}`;
    return { labels: kept, missing, type, why, unread: true };
  }
  const why = `the organisation has no Issue Type ${type}`;
  // Matched without case, as the labels are, and set as the organisation spells it.
  const named = types.find((each) => sameName(each, type)) ?? null;
  return { labels: kept, missing, type: named, why, unread: false };
}

/**
 * The issue's cards once any auto-add has had its moment, each without a
 * status put in `Backlog`, or else the issue added to the one board in
 * `Backlog`; why it is on no board when it cannot be put on one.
 *
 * decisions/053-plugin.md
 * decisions/061-plugin-anywhere.md
 */
function placed(deps: Deps, repository: string, number: number, boards: Board[]): Card[] | string {
  const { gh } = deps;
  const looks = boards.length > 0 ? LOOKS : UNLINKED_LOOKS;
  let found = cardsOf(gh, repository, number);
  for (let look = 1; look < looks && found.cards.length === 0; look++) {
    deps.sleep(APART_MS);
    found = cardsOf(gh, repository, number);
  }
  if (found.cards.length > 0) return found.cards.map((each) => inBacklog(gh, each));
  if (boards.length === 0) return "the repository has none with a Status field";
  if (boards.length > 1) {
    return `the repository has ${boards.length} boards and none added it; put it on the right one`;
  }
  const board = boards[0] as Board;
  if (!hasStatus(board.field.options, "Backlog")) {
    return `the board ${printable(board.title)} has no status Backlog`;
  }
  return [toBacklog(gh, addToBoard(gh, board, found.id))];
}

/**
 * Whether GitHub's answer is a 403 saying the token may not, as opposed to the
 * 403 it also gives for a rate limit or abuse detection, which is worth retrying.
 *
 * decisions/070-plugin-follow-ups.md
 */
function deniedToToken(message: string): boolean {
  return /HTTP 403/.test(message) && /not accessible by|must have admin rights/i.test(message);
}

/**
 * Sets the issue's Issue Type when there is one to set; answers why it is
 * without one, or null when it was set. A type tried because the list could
 * not be read, and refused, is left out; any other refusal is a failure.
 *
 * decisions/061-plugin-anywhere.md
 * decisions/070-plugin-follow-ups.md
 */
function typed(
  gh: Gh,
  repository: string,
  number: number,
  can: { type: string | null; why: string; unread: boolean }
): string | null {
  if (can.type === null) return can.why;
  // `gh issue create` cannot set the Issue Type.
  const path = `repos/${repository}/issues/${number}`;
  try {
    ghText(gh, ["api", path, "-X", "PATCH", "-f", `type=${can.type}`]);
    return null;
  } catch (error) {
    // Only GitHub refusing the type: a 422, or a 403 saying the token may not;
    // anything else, a fault, a limit or a 404, still fails, naming the issue.
    const { message } = error as Error;
    const refused = deniedToToken(message) || /HTTP 422/.test(message);
    if (!can.unread || !refused) throw error;
    return `${can.why}, and setting it was refused: ${printable(message)}`;
  }
}

/**
 * Opens the issue and answers its URL and the board it is on, in its status.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 * decisions/070-plugin-follow-ups.md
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
  let boards: Board[] | null = null;
  try {
    boards = boardsOf(gh, repository);
  } catch (error) {
    if (!lacksProjectScope(error)) throw error;
  }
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
    const without = typed(gh, repository, number, can);
    if (without === null) {
      output.out(`Opened ${url} as a ${printable(can.type as string)}`);
    } else {
      output.out(`Opened ${url}`);
      output.out(`Without the Issue Type ${type}: ${without}`);
    }
    for (const name of can.missing) {
      output.out(`Without the label ${printable(name)}: the repository has no such label`);
    }
    if (boards === null) {
      output.out(`Board not read: ${NO_PROJECT_SCOPE}; a board's auto-add may still have added it`);
      return;
    }
    const cards = placed(deps, repository, number, boards);
    if (typeof cards === "string") {
      output.out(`On no board: ${cards}`);
      return;
    }
    for (const card of cards) {
      output.out(`On ${card.board} in ${card.status ?? "no status"}`);
    }
  } catch (error) {
    const message = `Opened ${url}, but ${printable((error as Error).message)}; finish it there, and do not open it again`;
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
