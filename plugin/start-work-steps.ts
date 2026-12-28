/**
 * Starts work on an agreed issue: moves its card through `Ready` to
 * `In Progress`, then creates its branch from the default branch as GitHub
 * has it, the card put back when the branch cannot be made. The skill has checked the agreement and the start; GitHub's CLI and
 * git are passed in, so the tests need neither.
 *
 * decisions/053-plugin.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { runGh, runGit } from "../shared/programs.ts";
import { type Card, cardToStart, isBranchName, movesToStart, optionOf } from "./board-plan.ts";
import { cardsOf, clearStatus, type Gh, ghText, repositoryOf, setStatus } from "./github.ts";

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
 * name git takes no branch by, a branch that exists already, and changes to
 * tracked files, which would otherwise come along onto the new branch.
 *
 * decisions/053-plugin.md
 */
function checkBranch(deps: Deps, branch: string): void {
  if (!deps.git(["check-ref-format", "--branch", branch]).ok) {
    throw new Error(`git takes no branch named ${branch}`);
  }
  if (deps.git(["rev-parse", "--verify", "--quiet", `refs/heads/${branch}`]).ok) {
    throw new Error(`${branch} exists already`);
  }
  if (gitText(deps, ["ls-remote", "--heads", "origin", `refs/heads/${branch}`]).trim() !== "") {
    throw new Error(`${branch} exists already on origin`);
  }
  if (gitText(deps, ["status", "--porcelain", "--untracked-files=no"]).trim() !== "") {
    throw new Error("tracked files have changes; commit or stash them first");
  }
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
 * Starts `issue` on `branch`. Everything is read and checked before anything
 * changes; then the card moves and the branch is made, in the workflow's
 * order. git can refuse a branch for reasons no check foresees, so when a
 * move or the branch fails, the card goes back where it was, and the board
 * never shows work started with no branch.
 *
 * decisions/053-plugin.md
 */
export function startWork(deps: Deps, output: Output, issue: number, branch: string): void {
  checkBranch(deps, branch);
  const head = ["repo", "view", "--json", "defaultBranchRef", "-q", ".defaultBranchRef.name"];
  const main = ghText(deps.gh, head).trim();
  gitText(deps, ["fetch", "--quiet", "origin", `+refs/heads/${main}:refs/remotes/origin/${main}`]);
  const repository = repositoryOf(deps.gh);
  const card = cardToStart(cardsOf(deps.gh, repository, issue).cards, issue);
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
  output.out(`On ${branch}, from origin/${main}`);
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
