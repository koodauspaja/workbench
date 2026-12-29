/**
 * Starts work on an issue a human agreed and started: its card through `Ready`
 * to `In Progress`, then its branch from the default branch as GitHub has it.
 * GitHub's CLI and git are passed in, for the tests.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { runGh, runGit } from "../shared/programs.ts";
import { type Card, cardToStart, isBranchName, movesToStart, optionOf } from "./board-plan.ts";
import {
  cardsOf,
  clearStatus,
  type Gh,
  ghText,
  graphql,
  lacksProjectScope,
  NO_PROJECT_SCOPE,
  printable,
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
  git: (args: readonly string[]) => Ran;
}

/**
 * How to run the command.
 *
 * decisions/053-plugin.md
 */
export const USAGE = "Usage: node start-work.ts <issue> <branch>";

/**
 * git's output; throws with what git said when it fails.
 *
 * decisions/053-plugin.md
 */
function gitText(deps: Deps, args: readonly string[]): string {
  const ran = deps.git(args);
  if (!ran.ok) throw new Error(`git ${args[0]} failed: ${ran.stderr.trim()}`);
  return ran.stdout;
}

/**
 * Refuses, before anything changes, what would stop the branch being made: a
 * name git takes no branch by, a branch only `origin` has, and changes to
 * tracked files; answers whether the branch exists here already.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 */
function checkBranch(deps: Deps, branch: string): boolean {
  if (!deps.git(["check-ref-format", "--branch", branch]).ok) {
    throw new Error(`git takes no branch named ${branch}`);
  }
  const ref = `refs/heads/${branch}`;
  if (deps.git(["rev-parse", "--verify", "--quiet", ref]).ok) return true;
  if (gitText(deps, ["ls-remote", "--heads", "origin", ref]).trim() !== "") {
    throw new Error(`${branch} exists already on origin`);
  }
  if (gitText(deps, ["status", "--porcelain", "--untracked-files=no"]).trim() !== "") {
    throw new Error("tracked files have changes; commit or stash them first");
  }
  return false;
}

/**
 * The refusal of a branch that exists here already. With the card in
 * `In Progress`, a start may have made it, which only the developer can tell,
 * so it says how to go on rather than guessing.
 *
 * decisions/057-plugin-tightening.md
 */
function existing(deps: Deps, issue: number, branch: string): Error {
  let status: string | null = null;
  try {
    status =
      cardToStart(cardsOf(deps.gh, repositoryOf(deps.gh), issue).cards, issue)?.status ?? null;
  } catch {
    // Without the card, the plain refusal is all there is to say.
  }
  return new Error(
    status === "In Progress"
      ? `${branch} exists already, and #${issue} is in In Progress: if this start made it, switch to it with git switch ${branch}`
      : `${branch} exists already`
  );
}

/**
 * Puts `card` back in the status it was read in.
 *
 * decisions/053-plugin.md
 */
function restore(gh: Gh, card: Card): void {
  if (card.status === null) clearStatus(gh, card);
  else setStatus(gh, card, optionOf(card, card.status));
}

/**
 * Starts `issue` on `branch`: checked first, then the card moved and the
 * branch made, the card put back when either fails; with no board to move
 * the card on, the branch alone.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 */
export function startWork(deps: Deps, output: Output, issue: number, branch: string): void {
  if (checkBranch(deps, branch)) throw existing(deps, issue, branch);
  const head = ["repo", "view", "--json", "defaultBranchRef", "-q", ".defaultBranchRef.name"];
  const main = ghText(deps.gh, head).trim();
  const shown = printable(main);
  gitText(deps, ["fetch", "--quiet", "origin", `+refs/heads/${main}:refs/remotes/origin/${main}`]);
  const repository = repositoryOf(deps.gh);
  let card: Card | null = null;
  let skipped = `#${issue} is on no board with Ready and In Progress`;
  try {
    card = cardToStart(cardsOf(deps.gh, repository, issue).cards, issue);
  } catch (error) {
    if (!lacksProjectScope(error)) throw error;
    // The board was what proved the issue exists, so it is asked without it:
    // GraphQL's issue is never a pull request, and needs no project access.
    const [owner, name] = repository.split("/") as [string, string];
    const query = `query($owner: String!, $name: String!, $number: Int!) {
      repository(owner: $owner, name: $name) { issue(number: $number) { number } }
    }`;
    const found = graphql(deps.gh, query, { owner, name, number: issue }) as {
      repository: { issue: { number: number } | null };
    };
    if (found.repository.issue === null) throw new Error(`${repository} has no issue #${issue}`);
    skipped = `#${issue}'s board could not be read: ${NO_PROJECT_SCOPE}`;
  }
  if (card === null) {
    output.out(`${skipped}: the board was skipped`);
    gitText(deps, ["switch", "--quiet", "-c", branch, `origin/${main}`]);
    output.out(`On ${branch}, from origin/${shown}`);
    return;
  }
  const moves = movesToStart(card.status);
  const options = moves.map((status) => optionOf(card, status));
  let moved = false;
  try {
    moves.forEach((status, index) => {
      setStatus(deps.gh, card, options[index] as string);
      moved = true;
      output.out(`#${issue} on ${card.board}: ${status}`);
    });
    gitText(deps, ["switch", "--quiet", "-c", branch, `origin/${main}`]);
  } catch (error) {
    const { message } = error as Error;
    if (!moved) throw error;
    const was = card.status ?? "no status";
    try {
      restore(deps.gh, card);
    } catch (error_) {
      throw new Error(
        `${message}, and the card could not go back to ${was}: ${(error_ as Error).message}`
      );
    }
    throw new Error(`${message}; the card is back in ${was}`);
  }
  output.out(`On ${branch}, from origin/${shown}`);
}

/**
 * The command: arguments in, an exit code out.
 *
 * decisions/053-plugin.md
 */
export function runCommand(argv: readonly string[], deps: Deps, output: Output): number {
  const [issue = "", branch = "", ...rest] = argv.slice(2);
  if (!/^[1-9]\d*$/.test(issue) || !isBranchName(branch) || rest.length > 0) {
    output.err(USAGE);
    return 1;
  }
  try {
    startWork(deps, output, Number(issue), branch);
    return 0;
  } catch (error) {
    output.err(`Could not start #${issue}: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * Runs GitHub's CLI and git from their absolute paths.
 *
 * decisions/053-plugin.md
 */
export const defaultDeps: Deps = { gh: runGh, git: runGit };

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/053-plugin.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, defaultDeps, processOutput()));
}
