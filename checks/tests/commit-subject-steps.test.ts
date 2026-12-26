/**
 * The commit-subject check's three ways of reading subjects, with git and the
 * file system given by the test.
 *
 * decisions/020-commit-subject-check.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { Output } from "../../shared/command.ts";
import { type Deps, defaultDeps, runCheck, startCheck, USAGE } from "../commit-subject-steps.ts";

/**
 * An output that keeps what was written.
 *
 * decisions/020-commit-subject-check.md
 */
function recorder(): Output & { outs: string[]; errs: string[] } {
  const outs: string[] = [];
  const errs: string[] = [];
  return { outs, errs, out: (line) => outs.push(line), err: (line) => errs.push(line) };
}

/**
 * Dependencies answering with the given message file and git log.
 *
 * decisions/020-commit-subject-check.md
 */
function deps(log: string | null, message = ""): Deps & { gitArgs: (readonly string[])[] } {
  const gitArgs: (readonly string[])[] = [];
  return {
    gitArgs,
    readFile: () => message,
    git: (args) => {
      gitArgs.push(args);
      return log;
    },
  };
}

const run = (args: string[], given: Deps, output = recorder()) =>
  runCheck(["node", "checks/commit-subject.ts", ...args], given, output);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("runCheck", () => {
  it("passes a message file whose subject names the change", () => {
    expect(run(["--message", ".git/COMMIT_EDITMSG"], deps(null, "feat: add a check\n\nWhy."))).toBe(
      0
    );
  });

  it("refuses a message file whose subject names the review", () => {
    const output = recorder();
    expect(run(["--message", "m"], deps(null, "fix: answer Sourcery\n"), output)).toBe(1);
    expect(output.errs[1]).toBe('  fix: answer Sourcery  ("answer Sourcery")');
  });

  it.each([
    ["feat: add a check", 0],
    ["  fix: address review feedback  ", 1],
    ["# fix: answer Sourcery", 1],
  ])("judges the title %j", (title, code) => {
    expect(run(["--subject", title], deps(null))).toBe(code);
  });

  it("reads a range's commits with git, after --end-of-options", () => {
    const ids = ["a".repeat(40), "b".repeat(40)];
    const given = deps(`${ids[0]}\tfeat: one\n${ids[1]}\tfix: two\n`);
    expect(run(["main..HEAD"], given)).toBe(0);
    expect(given.gitArgs).toEqual([["log", "--format=%H%x09%s", "--end-of-options", "main..HEAD"]]);
  });

  it("names each refused commit in a range, a subject's own tabs kept", () => {
    const output = recorder();
    const log = `${"c".repeat(40)}\tfix: answer\tSourcery\n${"d".repeat(40)}\tfeat: fine\n`;
    expect(run(["origin/main~3..HEAD^"], deps(log), output)).toBe(1);
    expect(output.errs[1]).toBe(`  ccccccc fix: answer\tSourcery  ("answer\tSourcery")`);
  });

  it("fails when git cannot read the range", () => {
    const output = recorder();
    expect(run(["main..nowhere"], deps(null), output)).toBe(1);
    expect(output.errs).toEqual(["git could not read the commits in main..nowhere."]);
  });

  it.each([
    [[]],
    [["--message"]],
    [["--subject"]],
    [["--all..HEAD"]],
    [["main..-x"]],
    [["main.."]],
    [["main...HEAD"]],
    [["main..HEAD", "extra"]],
    [["--subject", "a", "b"]],
    [["two words..HEAD"]],
  ])("prints its usage for %j", (args) => {
    const output = recorder();
    const given = deps("");
    expect(run(args, given, output)).toBe(1);
    expect(output.errs).toEqual([USAGE]);
    expect(given.gitArgs).toEqual([]);
  });
});

describe("defaultDeps", () => {
  it("reads a file", () => {
    expect(defaultDeps.readFile("checks/tests/fixtures/main-subjects/workbench.txt")).toContain(
      "\n"
    );
  });

  it("runs git and answers its output, or null when it fails", () => {
    expect(defaultDeps.git(["--version"])).toMatch(/^git version/);
    expect(defaultDeps.git(["no-such-command"])).toBeNull();
  });

  it("answers null when git cannot be found", () => {
    vi.stubEnv("GIT_EXECUTABLE", "/no/such/git");
    expect(defaultDeps.git(["--version"])).toBeNull();
    vi.unstubAllEnvs();
  });
});

describe("startCheck", () => {
  it("runs on this process's arguments and streams", async () => {
    vi.spyOn(process, "argv", "get").mockReturnValue([
      "node",
      "checks/commit-subject.ts",
      "--subject",
      "fix: answer Sourcery",
    ]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCheck()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(
      "Refused: a commit subject names the review instead of the change:\n"
    );
  });
});
