/**
 * What the release tool's tests share: an output that keeps what was written,
 * and a real git repository in a temporary folder with a bare `origin`, so
 * the steps run against git itself.
 *
 * decisions/027-release-tool.md
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Output } from "../../shared/command.ts";
import { gitPath } from "../../shared/executable.ts";
import { type Ran, runFile } from "../../shared/process.ts";
import type { Git } from "../next-version-steps.ts";

/**
 * An output that keeps what was written, by stream.
 *
 * decisions/027-release-tool.md
 */
export function recorder(): Output & { outs: string[]; errs: string[] } {
  const outs: string[] = [];
  const errs: string[] = [];
  return { outs, errs, out: (line) => outs.push(line), err: (line) => errs.push(line) };
}

/**
 * A commit's author and committer, and a fixed date, so a commit's date is
 * known to the test.
 *
 * decisions/027-release-tool.md
 */
const IDENTITY = {
  GIT_AUTHOR_NAME: "Test",
  GIT_AUTHOR_EMAIL: "test@example.com",
  GIT_COMMITTER_NAME: "Test",
  GIT_COMMITTER_EMAIL: "test@example.com",
  GIT_AUTHOR_DATE: "2026-12-20T12:00:00Z",
  GIT_COMMITTER_DATE: "2026-12-20T12:00:00Z",
};

/**
 * A repository under test.
 *
 * decisions/027-release-tool.md
 */
export interface Repo {
  /** Its working tree. */
  dir: string;
  /** git, run in the working tree, as the steps take it. */
  git: Git;
  /** git's output, failing the test when git fails. */
  run: (...args: string[]) => string;
  /** Writes `files` and commits them all with `message`, answering the commit. */
  commit: (message: string, files: Record<string, string>) => string;
  /** Removes both folders. */
  remove: () => void;
}

/**
 * A new repository on `main`, with a bare `origin` it pushes to.
 *
 * decisions/027-release-tool.md
 */
export function makeRepo(): Repo {
  const root = mkdtempSync(join(tmpdir(), "release-test-"));
  const dir = join(root, "work");
  const origin = join(root, "origin.git");
  const binary = gitPath() as string;
  const git: Git = (args, input, env) =>
    runFile(binary, ["-C", dir, ...args], {
      env: { ...IDENTITY, ...env },
      ...(input === undefined ? {} : { input }),
    });
  const run = (...args: string[]) => {
    const ran: Ran = git(args);
    if (!ran.ok) throw new Error(`git ${args.join(" ")}: ${ran.stderr}`);
    return ran.stdout.trim();
  };
  mkdirSync(dir);
  runFile(binary, ["init", "--quiet", "--bare", "--initial-branch=main", origin]);
  run("init", "--quiet", "--initial-branch=main");
  run("remote", "add", "origin", origin);
  return {
    dir,
    git,
    run,
    commit: (message, files) => {
      for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(dir, path)), { recursive: true });
        writeFileSync(join(dir, path), text);
      }
      run("add", "--all");
      run("commit", "--quiet", "--allow-empty", "-m", message);
      return run("rev-parse", "HEAD");
    },
    remove: () => rmSync(root, { recursive: true, force: true }),
  };
}

/**
 * A manifest's text, as a package's is written.
 *
 * decisions/027-release-tool.md
 */
export function manifest(name: string, version: string): string {
  return `${JSON.stringify({ name, version }, null, 2)}\n`;
}
