/**
 * How the plugin's commands read and change GitHub: through GitHub's CLI, from
 * its absolute path, answering JSON, with the board's cards read from an
 * issue's side.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 * decisions/073-new-project-github.md
 */

import type { Ran } from "../shared/process.ts";
import type { Card } from "./board-plan.ts";

/**
 * GitHub's CLI, answering what it printed.
 *
 * decisions/053-plugin.md
 */
export type Gh = (args: readonly string[], input?: string) => Ran;

/**
 * What the CLI printed for `args`, given `input` on its standard input;
 * throws with what it said when it fails.
 *
 * decisions/053-plugin.md
 * decisions/073-new-project-github.md
 */
export function ghText(gh: Gh, args: readonly string[], input?: string): string {
  const ran = input === undefined ? gh(args) : gh(args, input);
  if (!ran.ok) throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${ran.stderr.trim()}`);
  return ran.stdout;
}

/**
 * The CLI's JSON answer to `args`.
 *
 * decisions/053-plugin.md
 */
export function ghJson(gh: Gh, args: readonly string[]): unknown {
  return JSON.parse(ghText(gh, args));
}

/**
 * A GraphQL query's data, its variables sent as strings and `number` as an
 * integer.
 *
 * decisions/053-plugin.md
 */
export function graphql(
  gh: Gh,
  query: string,
  variables: Record<string, string | number>
): unknown {
  const args = Object.entries(variables).flatMap(([name, value]) => [
    typeof value === "number" ? "-F" : "-f",
    `${name}=${value}`,
  ]);
  return (ghJson(gh, ["api", "graphql", "-f", `query=${query}`, ...args]) as { data: unknown })
    .data;
}

/**
 * The repository the command runs in, `owner/name`, as GitHub's CLI resolves
 * it from the clone.
 *
 * decisions/053-plugin.md
 */
export function repositoryOf(gh: Gh): string {
  return ghText(gh, ["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim();
}

/**
 * An issue's cards with each board's `Status` field: read from the issue's
 * side, since a board's own item list lags behind a new issue for minutes.
 *
 * decisions/053-plugin.md
 */
const CARDS_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issue(number: $number) {
      id
      projectItems(first: 100) {
        pageInfo { hasNextPage }
        nodes {
          id
          fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } }
          project {
            id
            title
            field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } }
          }
        }
      }
    }
  }
}`;

/**
 * Text GitHub supplies, such as a file, board or status name, with what a
 * terminal would act on or hide written out, backslashes included, so it
 * prints as it is.
 *
 * decisions/057-plugin-tightening.md
 */
export function printable(text: string): string {
  return text.replaceAll(/[\\\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, (char) => {
    const code = (char.codePointAt(0) as number).toString(16);
    return char === "\\" ? String.raw`\\` : String.raw`\u{${code}}`;
  });
}

/**
 * A status's options with their names made printable.
 *
 * decisions/057-plugin-tightening.md
 */
export function printableOptions(options: Card["options"]): Card["options"] {
  return options.map((option) => ({ ...option, name: printable(option.name) }));
}

/**
 * A name made printable, or null when there is none.
 *
 * decisions/057-plugin-tightening.md
 */
function nameOrNull(name: string | undefined): string | null {
  return name === undefined ? null : printable(name);
}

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
export type Board = { id: string; title: string; field: { id: string; options: Card["options"] } };

/**
 * The repository's boards that have a `Status` field; throws when there are
 * more than one read holds.
 *
 * decisions/053-plugin.md
 * decisions/061-plugin-anywhere.md
 * decisions/073-new-project-github.md
 */
export function boardsOf(gh: Gh, repository: string): Board[] {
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
 * Whether an error is GitHub refusing a token without access to projects,
 * which `gh auth refresh -s project` grants: the board is then skipped and
 * said, while any other failure still stops the command.
 *
 * decisions/061-plugin-anywhere.md
 */
export function lacksProjectScope(error: unknown): boolean {
  const denied =
    /INSUFFICIENT_SCOPES|read:project|required scopes|not accessible by (?:personal access token|integration)/;
  return denied.test((error as Error).message);
}

/**
 * How a skipped board is explained when the token cannot read projects.
 *
 * decisions/061-plugin-anywhere.md
 */
export const NO_PROJECT_SCOPE =
  "the token cannot read projects (gh auth refresh -s project, or Projects access in a fine-grained token's settings)";

/**
 * A GraphQL query about issue `issue` of `repository`; throws saying the
 * repository has no such issue when GitHub cannot find it, which it answers
 * with an error, for a pull request's number too.
 *
 * decisions/061-plugin-anywhere.md
 */
export function issueQuery(
  gh: Gh,
  query: string,
  repository: string,
  issue: number
): { repository: { issue: Record<string, unknown> } } {
  const [owner, name] = repository.split("/") as [string, string];
  const missing = new Error(`${repository} has no issue #${issue}`);
  let answer: { repository: { issue: Record<string, unknown> | null } | null };
  try {
    answer = graphql(gh, query, { owner, name, number: issue }) as typeof answer;
  } catch (error) {
    if (!(error as Error).message.includes("Could not resolve to an Issue")) throw error;
    throw missing;
  }
  // Also when an answer that found nothing, issue or repository, came back without the error.
  if ((answer.repository?.issue ?? null) === null) throw missing;
  return answer as { repository: { issue: Record<string, unknown> } };
}

/**
 * An issue's node id and its cards.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 */
export function cardsOf(gh: Gh, repository: string, issue: number): { id: string; cards: Card[] } {
  type Node = {
    id: string;
    fieldValueByName: { name: string } | null;
    project: { id: string; title: string; field: { id: string; options: Card["options"] } | null };
  };
  const found = issueQuery(gh, CARDS_QUERY, repository, issue).repository.issue as {
    id: string;
    projectItems: { pageInfo: { hasNextPage: boolean }; nodes: Node[] };
  };
  // A card not read could be the one to move, or make the choice ambiguous.
  if (found.projectItems.pageInfo.hasNextPage) {
    throw new Error(`#${issue} is on more boards than one read holds`);
  }
  const cards = found.projectItems.nodes.flatMap((node): Card[] =>
    node.project.field === null
      ? []
      : [
          {
            item: node.id,
            project: node.project.id,
            board: printable(node.project.title),
            status: nameOrNull(node.fieldValueByName?.name),
            field: node.project.field.id,
            options: printableOptions(node.project.field.options),
          },
        ]
  );
  return { id: found.id, cards };
}

/**
 * Puts a card in the status whose option id is `option`.
 *
 * decisions/053-plugin.md
 */
export function setStatus(gh: Gh, card: Card, option: string): void {
  ghText(gh, ["project", "item-edit", ...where(card), "--single-select-option-id", option]);
}

/**
 * Takes a card's status away, leaving it in none.
 *
 * decisions/053-plugin.md
 */
export function clearStatus(gh: Gh, card: Card): void {
  ghText(gh, ["project", "item-edit", ...where(card), "--clear"]);
}

/**
 * The arguments naming a card's `Status` field to `gh project item-edit`.
 *
 * decisions/053-plugin.md
 */
function where(card: Card): string[] {
  return ["--id", card.item, "--project-id", card.project, "--field-id", card.field];
}
