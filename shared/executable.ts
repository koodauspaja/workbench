/**
 * Where git, GitHub's CLI and npm live: named places, never a name looked up
 * through `PATH`, which whoever controls the environment could point anywhere.
 *
 * decisions/020-commit-subject-check.md
 * decisions/027-release-tool.md
 */

import { accessSync, constants } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";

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
 * The places GitHub's CLI is installed on Linux, GitHub's runners included,
 * macOS (Homebrew's) and Windows.
 *
 * decisions/027-release-tool.md
 */
export const GH_CANDIDATES = [
  "/usr/bin/gh",
  "/usr/local/bin/gh",
  "/opt/homebrew/bin/gh",
  String.raw`C:\Program Files\GitHub CLI\gh.exe`,
] as const;

/**
 * The npm installed beside the Node running this, which is where Node's
 * installers, and an `npm install --global npm`, put it.
 *
 * decisions/027-release-tool.md
 */
export const NPM_CANDIDATES = [join(dirname(process.execPath), "npm")] as const;

/**
 * A process's environment, as read here.
 *
 * decisions/027-release-tool.md
 */
export type Env = Readonly<Record<string, string | undefined>>;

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
 * A program's absolute path: the `variable` named in `env` when it is an
 * absolute, runnable file, else the first candidate that is runnable, else
 * `null`. A named path that does not qualify answers `null`, never a fallback.
 *
 * decisions/027-release-tool.md
 */
export function executablePath(
  variable: string,
  candidates: readonly string[],
  env: Env = process.env,
  isRunnable: (path: string) => boolean = runnable
): string | null {
  const named = env[variable];
  if (named !== undefined && named !== "") {
    return isAbsolute(named) && isRunnable(named) ? named : null;
  }
  return candidates.find(isRunnable) ?? null;
}

/**
 * git's absolute path, which `GIT_EXECUTABLE` may name.
 *
 * decisions/020-commit-subject-check.md
 */
export function gitPath(
  env: Env = process.env,
  candidates: readonly string[] = GIT_CANDIDATES,
  isRunnable: (path: string) => boolean = runnable
): string | null {
  return executablePath("GIT_EXECUTABLE", candidates, env, isRunnable);
}

/**
 * GitHub's CLI's absolute path, which `GH_EXECUTABLE` may name.
 *
 * decisions/027-release-tool.md
 */
export function ghPath(env: Env = process.env): string | null {
  return executablePath("GH_EXECUTABLE", GH_CANDIDATES, env);
}

/**
 * npm's absolute path, which `NPM_EXECUTABLE` may name.
 *
 * decisions/027-release-tool.md
 */
export function npmPath(env: Env = process.env): string | null {
  return executablePath("NPM_EXECUTABLE", NPM_CANDIDATES, env);
}
