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
  const here = deps.git(["rev-parse", "--verify", "--quiet", ref]).ok;
  // On the branch already, edits are the work itself, and nothing moves them.
  if (here && gitText(deps, ["branch", "--show-current"]).trim() === branch) return true;
  if (!here && gitText(deps, ["ls-remote", "--heads", "origin", ref]).trim() !== "") {
    throw new Error(`${branch} exists already on origin`);
  }
  if (gitText(deps, ["status", "--porcelain", "--untracked-files=no"]).trim() !== "") {
    throw new Error("tracked files have changes; commit or stash them first");
  }
  return here;
}

/**
 * A start run again once it had finished, or was cut off after the branch:
 * with the branch marked as made for this issue and the card in `In Progress`,
 * switches to the branch and says so; otherwise the branch is other work's.
 *
 * decisions/057-plugin-tightening.md
 */
function resume(deps: Deps, output: Output, issue: number, branch: string): void {
  if (deps.git(["config", "--get", markOf(branch)]).stdout.trim() !== String(issue)) {
    throw new Error(`${branch} exists already, and start-work did not make it for #${issue}`);
  }
  const card = cardToStart(cardsOf(deps.gh, repositoryOf(deps.gh), issue).cards, issue);
  if (card.status !== "In Progress") {
    throw new Error(`${branch} exists already, and #${issue} is not in In Progress`);
  }
  gitText(deps, ["switch", "--quiet", branch]);
  output.out(`#${issue} is in In Progress on ${card.board}, and ${branch} exists: already started`);
  output.out(`On ${branch}`);
}

/**
 * The git setting in which a branch start-work made keeps its issue's number,
 * so that running it again knows the branch is this start's.
 *
 * decisions/057-plugin-tightening.md
 */
function markOf(branch: string): string {
  return `branch.${branch}.workbench-issue`;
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
 * branch made, the card put back when either fails; a start already made on
 * the branch is resumed instead.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 */
export function startWork(deps: Deps, output: Output, issue: number, branch: string): void {
  if (checkBranch(deps, branch)) {
    resume(deps, output, issue, branch);
    return;
  }
  const head = ["repo", "view", "--json", "defaultBranchRef", "-q", ".defaultBranchRef.name"];
  const main = ghText(deps.gh, head).trim();
  gitText(deps, ["fetch", "--quiet", "origin", `+refs/heads/${main}:refs/remotes/origin/${main}`]);
  const repository = repositoryOf(deps.gh);
  const card = cardToStart(cardsOf(deps.gh, repository, issue).cards, issue);
  const moves = movesToStart(card.status);
  const options = moves.map((status) => optionOf(card, status));
  let moved = false;
  let marked = false;
  try {
    moves.forEach((status, index) => {
      setStatus(deps.gh, card, options[index] as string);
      moved = true;
      output.out(`#${issue} on ${card.board}: ${status}`);
    });
    // Marked before the branch exists, so no moment has the branch without it.
    gitText(deps, ["config", markOf(branch), String(issue)]);
    marked = true;
    gitText(deps, ["switch", "--quiet", "-c", branch, `origin/${main}`]);
  } catch (error) {
    const { message } = error as Error;
    // A mark left for a branch that was never made would mark the next one of that name.
    if (marked) deps.git(["config", "--unset", markOf(branch)]);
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
