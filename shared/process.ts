/**
 * Running a program found by `executable.ts`, with its output read whole: what
 * the release tool does through git, GitHub's CLI and npm.
 *
 * decisions/027-release-tool.md
 */

import { spawnSync } from "node:child_process";
import type { Env } from "./executable.ts";

/**
 * What a program answered: whether it exited 0, and its two streams.
 *
 * decisions/027-release-tool.md
 */
export interface Ran {
  ok: boolean;
  stdout: string;
  stderr: string;
}

/**
 * How to run it: the folder, text for its standard input, and variables added
 * to this process's environment.
 *
 * decisions/027-release-tool.md
 */
export interface RunOptions {
  cwd?: string;
  input?: string;
  env?: Env;
}

/**
 * Runs `file` with `args`, never through a shell, and waits for it. A program
 * that cannot be started answers as a failure, with the reason on `stderr`.
 *
 * decisions/027-release-tool.md
 */
export function runFile(file: string, args: readonly string[], options: RunOptions = {}): Ran {
  const result = spawnSync(file, [...args], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    ...(options.input === undefined ? {} : { input: options.input }),
    env: { ...process.env, ...options.env },
  });
  // A program that never started has no streams, only the error.
  if (result.error !== undefined) return { ok: false, stdout: "", stderr: result.error.message };
  return { ok: result.status === 0, stdout: result.stdout, stderr: result.stderr };
}
