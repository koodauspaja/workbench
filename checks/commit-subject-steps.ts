/**
 * Reads the subjects to judge: a commit message file (for the commit-msg
 * hook), a pull request's title, or every commit in a range. The reading is
 * passed in, so the tests need no git.
 *
 * decisions/020-commit-subject-check.md
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { type Output, processOutput } from "../shared/command.ts";
import { gitPath } from "../shared/executable.ts";
import { type Offender, processPhrase, refusal, subjectOf } from "./commit-subject-plan.ts";

/**
 * What the check reads through.
 *
 * decisions/020-commit-subject-check.md
 */
export interface Deps {
  /** A file's contents; throws when it cannot be read. */
  readFile: (path: string) => string;
  /** git's output, or `null` when git fails or cannot be found. */
  git: (args: readonly string[]) => string | null;
}

/**
 * How to run the check.
 *
 * decisions/020-commit-subject-check.md
 */
export const USAGE =
  "Usage: koodauspaja-commit-subject --message <file> | --subject <text> | <base>..<head>";

/**
 * A range's two ends: a commit id or a branch-like name each, with `~` and `^`
 * allowed after it, never starting with `-` or `.`, so git cannot read either
 * as an option; and two dots only, since three make a symmetric range.
 *
 * decisions/020-commit-subject-check.md
 */
const RANGE = /^(?!.*\.{3})[\w/][\w./~^-]*\.\.[\w/][\w./~^-]*$/;

/**
 * The offender, if any, of one subject with no commit.
 *
 * decisions/020-commit-subject-check.md
 */
function judged(subject: string): Offender[] {
  const phrase = processPhrase(subject);
  return phrase === null ? [] : [{ commit: null, subject, phrase }];
}

/**
 * The offenders among a range's commits, from `git log` lines of a commit id,
 * a tab and the subject, which may hold tabs of its own. `null` when git
 * cannot read the range.
 *
 * decisions/020-commit-subject-check.md
 */
function rangeOffenders(range: string, deps: Deps): Offender[] | null {
  const log = deps.git(["log", "--format=%H%x09%s", "--end-of-options", range]);
  if (log === null) return null;
  return log
    .split("\n")
    .filter((line) => line !== "")
    .flatMap((line) => {
      const tab = line.indexOf("\t");
      const subject = line.slice(tab + 1);
      const phrase = processPhrase(subject);
      return phrase === null ? [] : [{ commit: line.slice(0, tab), subject, phrase }];
    });
}

/**
 * The command: arguments in, an exit code out. A title is taken as written,
 * a leading `#` included, since a squash merge makes it the subject.
 *
 * decisions/020-commit-subject-check.md
 */
export function runCheck(argv: readonly string[], deps: Deps, output: Output): number {
  const [first, second, ...rest] = argv.slice(2);
  let offenders: Offender[] | null;
  if (rest.length > 0 || first === undefined) {
    offenders = null;
  } else if (first === "--message" && second !== undefined) {
    offenders = judged(subjectOf(deps.readFile(second)));
  } else if (first === "--subject" && second !== undefined) {
    offenders = judged(second.trim());
  } else if (second === undefined && RANGE.test(first)) {
    const found = rangeOffenders(first, deps);
    if (found === null) {
      output.err(`git could not read the commits in ${first}.`);
      return 1;
    }
    offenders = found;
  } else {
    offenders = null;
  }
  if (offenders === null) {
    output.err(USAGE);
    return 1;
  }
  for (const line of offenders.length === 0 ? [] : refusal(offenders)) output.err(line);
  return offenders.length === 0 ? 0 : 1;
}

/**
 * Reads files from disk, and runs git from its absolute path.
 *
 * decisions/020-commit-subject-check.md
 */
export const defaultDeps: Deps = {
  readFile: (path) => readFileSync(path, "utf8"),
  git: (args) => {
    const binary = gitPath();
    if (binary === null) return null;
    const result = spawnSync(binary, [...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
    return result.status === 0 ? result.stdout : null;
  },
};

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/020-commit-subject-check.md
 */
export function startCheck(): Promise<number> {
  return Promise.resolve(runCheck(process.argv, defaultDeps, processOutput()));
}
