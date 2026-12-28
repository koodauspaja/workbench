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
 * How to run it: the folder, text for its standard input, variables added to
 * this process's environment, and how long it may take before it is stopped.
 *
 * decisions/027-release-tool.md
 * decisions/053-plugin.md
 */
export interface RunOptions {
  cwd?: string;
  input?: string;
  env?: Env;
  timeoutMs?: number;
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
    ...(options.timeoutMs === undefined ? {} : { timeout: options.timeoutMs }),
  });
  if ((result.error as NodeJS.ErrnoException | undefined)?.code === "ETIMEDOUT") {
    const seconds = (options.timeoutMs as number) / 1000;
    return { ok: false, stdout: "", stderr: `stopped after ${seconds} seconds with no answer` };
  }
  // A program that never started has no streams, only the error.
  if (result.error !== undefined) return { ok: false, stdout: "", stderr: result.error.message };
  return { ok: result.status === 0, stdout: result.stdout, stderr: result.stderr };
}
