/**
 * The programs the release commands and the plugin's commands run, each from
 * its absolute path, and today's date: what they use when the tests pass
 * nothing else.
 *
 * decisions/027-release-tool.md
 * decisions/053-plugin.md
 */

import { tmpdir } from "node:os";
import { ghPath, gitPath, npmPath } from "./executable.ts";
import { type Ran, runFile } from "./process.ts";

/**
 * A program found at `binary`, or a failure saying that `name` was not found.
 *
 * decisions/027-release-tool.md
 */
function found(binary: string | null, name: string, run: (binary: string) => Ran): Ran {
  return binary === null ? { ok: false, stdout: "", stderr: `${name} not found` } : run(binary);
}

/**
 * Runs git, with text on its input and variables added to its environment.
 *
 * decisions/027-release-tool.md
 */
export function runGit(args: readonly string[], input?: string, env?: Record<string, string>): Ran {
  return found(gitPath(), "git", (binary) =>
    runFile(binary, args, {
      ...(input === undefined ? {} : { input }),
      ...(env === undefined ? {} : { env }),
    })
  );
}

/**
 * How long a call of GitHub's CLI may take: one answers in seconds, so one
 * that stalls fails rather than holding its command for ever.
 *
 * decisions/053-plugin.md
 */
export const GH_TIMEOUT_MS = 60_000;

/**
 * Runs GitHub's CLI, with text on its input, stopped after `GH_TIMEOUT_MS`.
 *
 * decisions/027-release-tool.md
 * decisions/053-plugin.md
 */
export function runGh(args: readonly string[], input?: string): Ran {
  return found(ghPath(), "GitHub's CLI, gh,", (binary) =>
    runFile(binary, args, {
      timeoutMs: GH_TIMEOUT_MS,
      ...(input === undefined ? {} : { input }),
    })
  );
}

/**
 * Runs npm outside the checkout, so it reads no project's .npmrc, which could
 * name another registry or one of the job's tokens as a registry's, and with
 * no GitHub token in its environment; in `cwd` when given, a folder the caller
 * made, such as the one a new project's lockfile is made in.
 *
 * decisions/033-publish-checks.md
 * decisions/027-release-tool.md
 * decisions/074-new-project-files.md
 */
export function runNpm(args: readonly string[], cwd: string = tmpdir()): Ran {
  const options = { cwd, env: { GH_TOKEN: undefined, GITHUB_TOKEN: undefined } };
  return found(npmPath(), "npm, beside node,", (binary) => runFile(binary, args, options));
}

/**
 * Today's date in UTC, `YYYY-MM-DD`.
 *
 * decisions/027-release-tool.md
 */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}
