/**
 * Starts work on an agreed issue: moves its card through `Ready` to
 * `In Progress`, then creates its branch from the default branch as GitHub
 * has it. The skill has checked the agreement and the start; GitHub's CLI and
 * git are passed in, so the tests need neither.
 *
 * decisions/053-plugin.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { runGh, runGit } from "../shared/programs.ts";
import { cardToStart, isBranchName, movesToStart, optionOf } from "./board-plan.ts";
import { cardsOf, type Gh, ghText, repositoryOf, setStatus } from "./github.ts";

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
  if (gitText(deps, ["status", "--porcelain", "--untracked-files=no"]).trim() !== "") {
    throw new Error("tracked files have changes; commit or stash them first");
  }
}

/**
 * Starts `issue` on `branch`. Everything the branch needs is checked and
 * fetched before the card moves, and a move that fails stops before the
 * branch, so the board shows neither more nor less than what has started.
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
  for (const status of movesToStart(card.status)) {
    setStatus(deps.gh, card, optionOf(card, status));
    output.out(`#${issue} on ${card.board}: ${status}`);
  }
  gitText(deps, ["switch", "--quiet", "-c", branch, `origin/${main}`]);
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
