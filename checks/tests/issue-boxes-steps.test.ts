/**
 * The issue-box check as a command: the pull request and its issues read, an
 * unreadable one failing, and the arguments it refuses.
 *
 * decisions/021-issue-checkbox-check.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { Output, ReadJson } from "../../shared/command.ts";
import { checkBoxes, isRepository, runCheck, startCheck, USAGE } from "../issue-boxes-steps.ts";

const HERE = "koodauspaja/workbench";
const ENV = { GITHUB_REPOSITORY: HERE };

/** Answers each API path with the body given for it, and throws on any other. */
function answering(bodies: Record<string, unknown>): ReadJson {
  return async (path) => {
    if (!(path in bodies)) throw new Error(`no answer for ${path}`);
    return { body: bodies[path] };
  };
}

/** An output that keeps what was written. */
function recorder(): Output & { outs: string[]; errs: string[] } {
  const outs: string[] = [];
  const errs: string[] = [];
  return { outs, errs, out: (line) => outs.push(line), err: (line) => errs.push(line) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("isRepository", () => {
  it.each([
    [HERE, true],
    ["koodauspaja/.github", true],
    ["a/b.c-d_e", true],
    ["", false],
    ["workbench", false],
    ["a/b/c", false],
    ["../x", false],
    ["a/..", false],
    ["a/b?x=1", false],
  ])("reads %j as a repository: %s", (name, expected) => {
    expect(isRepository(name)).toBe(expected);
  });
});

describe("checkBoxes", () => {
  it("reads every issue the pull request closes, in its own repository", async () => {
    const read = answering({
      [`/repos/${HERE}/issues/9`]: "Closes #1\nFixes koodauspaja/other#2",
      [`/repos/${HERE}/issues/1`]: "- [x] done",
      "/repos/koodauspaja/other/issues/2": "- [ ] open",
    });
    const reader = vi.fn(read);
    const verdict = await checkBoxes(9, HERE, reader);
    expect(reader.mock.calls.map(([path]) => path)).toEqual([
      `/repos/${HERE}/issues/9`,
      `/repos/${HERE}/issues/1`,
      "/repos/koodauspaja/other/issues/2",
    ]);
    expect(verdict.passed).toBe(false);
    expect(verdict.lines[0]).toBe(
      "koodauspaja/other#2 has a box that is neither ticked nor explained:"
    );
  });

  it("passes a pull request with no description, which closes no issue", async () => {
    const verdict = await checkBoxes(9, HERE, answering({ [`/repos/${HERE}/issues/9`]: null }));
    expect(verdict).toEqual({
      passed: true,
      lines: ["This pull request closes no issue, so there are no boxes to check."],
    });
  });

  it("passes an issue with no description, which has no boxes", async () => {
    const read = answering({
      [`/repos/${HERE}/issues/9`]: "Closes #1",
      [`/repos/${HERE}/issues/1`]: null,
    });
    expect(await checkBoxes(9, HERE, read)).toEqual({
      passed: true,
      lines: ["Every checkbox on #1 is ticked or says why not."],
    });
  });

  it("throws on an answer with no body, and on a repository that is not one", async () => {
    await expect(checkBoxes(9, HERE, async () => ({}))).rejects.toThrow(
      `GitHub sent no body for ${HERE}#9`
    );
    await expect(checkBoxes(9, HERE, async () => null)).rejects.toThrow("no body");
    const read = answering({ [`/repos/${HERE}/issues/9`]: "Closes ../..#1" });
    await expect(checkBoxes(9, HERE, read)).rejects.toThrow("../.. is not a repository");
  });
});

describe("runCheck", () => {
  it("passes, saying what it checked, with the token it was given", async () => {
    const output = recorder();
    const reader = vi.fn((_token: string | undefined) =>
      answering({
        [`/repos/${HERE}/issues/9`]: "Closes #1",
        [`/repos/${HERE}/issues/1`]: "- [x] a",
      })
    );
    const env = { ...ENV, GH_TOKEN: "", GITHUB_TOKEN: "t" };
    expect(await runCheck(["node", "c", "9"], env, output, reader)).toBe(0);
    expect(reader).toHaveBeenCalledWith("t");
    expect(output.outs).toEqual(["Every checkbox on #1 is ticked or says why not."]);
  });

  it("reads without a token when none is set", async () => {
    const reader = vi.fn((_token: string | undefined) =>
      answering({ [`/repos/${HERE}/issues/9`]: "" })
    );
    expect(await runCheck(["node", "c", "9"], ENV, recorder(), reader)).toBe(0);
    expect(reader).toHaveBeenCalledWith(undefined);
  });

  it("fails on a bare box, naming it on stderr", async () => {
    const output = recorder();
    const reader = () =>
      answering({
        [`/repos/${HERE}/issues/9`]: "Closes #1",
        [`/repos/${HERE}/issues/1`]: "- [ ] open",
      });
    expect(await runCheck(["node", "c", "9"], ENV, output, reader)).toBe(1);
    expect(output.errs).toContain("  - [ ] open");
  });

  it("fails, saying so, when an issue cannot be read", async () => {
    const output = recorder();
    const reader = () => answering({ [`/repos/${HERE}/issues/9`]: "Closes #1" });
    expect(await runCheck(["node", "c", "9"], ENV, output, reader)).toBe(1);
    expect(output.errs).toEqual([
      `Could not check the boxes on #9: no answer for /repos/${HERE}/issues/1`,
    ]);
  });

  it.each([
    ["no pull request", ["node", "c"], ENV],
    ["a pull request that is not a number", ["node", "c", "9a"], ENV],
    ["pull request zero", ["node", "c", "0"], ENV],
    ["an extra argument", ["node", "c", "9", "10"], ENV],
    ["no repository", ["node", "c", "9"], {}],
    ["a repository that is not one", ["node", "c", "9"], { GITHUB_REPOSITORY: "workbench" }],
  ])("prints the usage for %s", async (_case, argv, env) => {
    const output = recorder();
    const reader = vi.fn();
    expect(await runCheck(argv, env, output, reader)).toBe(1);
    expect(output.errs).toEqual(USAGE);
    expect(reader).not.toHaveBeenCalled();
  });
});

describe("startCheck", () => {
  it("runs on this process's arguments, environment and streams", async () => {
    const fetch = vi.fn(async () => new Response('{"body":""}'));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("GITHUB_REPOSITORY", HERE);
    vi.stubEnv("GH_TOKEN", "");
    vi.stubEnv("GITHUB_TOKEN", "");
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "checks/issue-boxes.ts", "9"]);
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    expect(await startCheck()).toBe(0);
    expect(fetch).toHaveBeenCalledWith(
      `https://api.github.com/repos/${HERE}/issues/9`,
      expect.anything()
    );
    expect(stdout).toHaveBeenCalledWith(
      "This pull request closes no issue, so there are no boxes to check.\n"
    );
    vi.unstubAllEnvs();
  });
});
