/**
 * Where git lives: named places, never a name looked up through `PATH`, which
 * whoever controls the environment could point anywhere.
 *
 * decisions/020-commit-subject-check.md
 */

import { accessSync, constants } from "node:fs";
import { isAbsolute } from "node:path";

/**
 * The places git is installed on Linux, macOS (Apple's and Homebrew's) and
 * Windows.
 *
 * decisions/020-commit-subject-check.md
 */
export const GIT_CANDIDATES = [
  "/usr/bin/git",
  "/usr/local/bin/git",
  "/opt/homebrew/bin/git",
  String.raw`C:\Program Files\Git\cmd\git.exe`,
] as const;

/**
 * Whether a file exists and may be run.
 *
 * decisions/020-commit-subject-check.md
 */
function runnable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

/**
 * git's absolute path: `GIT_EXECUTABLE` when it names an absolute, runnable
 * file, else the first candidate that is runnable, else `null`.
 *
 * decisions/020-commit-subject-check.md
 */
export function gitPath(
  env: Readonly<Record<string, string | undefined>> = process.env,
  candidates: readonly string[] = GIT_CANDIDATES,
  isRunnable: (path: string) => boolean = runnable
): string | null {
  const named = env.GIT_EXECUTABLE;
  if (named !== undefined && named !== "") {
    return isAbsolute(named) && isRunnable(named) ? named : null;
  }
  return candidates.find(isRunnable) ?? null;
}
