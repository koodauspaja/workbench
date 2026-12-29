/**
 * Starting work: the card through `Ready` to `In Progress`, then the branch,
 * with GitHub's CLI and git stood in for.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import type { Ran } from "../../shared/process.ts";
import { type Deps, defaultDeps, runCommand, startCommand, USAGE } from "../start-work-steps.ts";
import { failed, fakeGh, issueCards, ok, type Rule, recorder } from "./gh.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * The rules of a repository whose issue #7 has a card in `status`.
 *
 * decisions/053-plugin.md
 */
const repository = (status: string | null): Rule[] => [
  [["repo", "nameWithOwner"], ok("example/project\n")],
  [["defaultBranchRef"], ok("main\n")],
  [["graphql", "projectItems"], issueCards(status)],
  [["project", "item-edit"], ok("{}")],
];

/**
 * Dependencies on `rules`, with git answering from `git`, a success by default.
 *
 * decisions/053-plugin.md
 */
function deps(rules: Rule[], git: (args: readonly string[]) => Ran = () => ok("")) {
  const { gh, calls } = fakeGh(rules);
  const gits: string[][] = [];
  const given: Deps = {
    gh,
    git: (args) => {
      gits.push([...args]);
      return args[0] === "rev-parse" ? failed("") : git(args);
    },
  };
  return { given, calls, gits };
}

/**
 * The last argument of each card edit: the option set, or `--clear`.
 *
 * decisions/053-plugin.md
 */
const edits = (calls: string[][]) =>
  calls.filter((call) => call[1] === "item-edit").map((call) => call.at(-1));

/**
 * What the GraphQL query asking whether an issue exists, with no board, holds.
 *
 * decisions/061-plugin-anywhere.md
 */
const ISSUE_QUERY = "issue(number: $number) { number }";

describe("runCommand", () => {
  it("moves the card through Ready to In Progress, then creates the branch", () => {
    const { given, calls, gits } = deps(repository("Backlog"));
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(0);
    const edit = (option: string) => [
      "project",
      "item-edit",
      "--id",
      "C0",
      "--project-id",
      "P0",
      "--field-id",
      "F1",
      "--single-select-option-id",
      option,
    ];
    expect(calls.filter((call) => call[1] === "item-edit")).toEqual([edit("R"), edit("IP")]);
    expect(gits.slice(4)).toEqual([
      ["fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"],
      ["switch", "--quiet", "-c", "chore/7-tidy", "origin/main"],
    ]);
    expect(output.outs).toEqual([
      "#7 on Board 0: Ready",
      "#7 on Board 0: In Progress",
      "On chore/7-tidy, from origin/main",
    ]);
  });

  it.each([
    [
      "In Progress",
      "chore/7-tidy exists already, and #7 is in In Progress: if this start made it, switch to it with git switch chore/7-tidy",
    ],
    ["Ready", "chore/7-tidy exists already"],
  ])("refuses a branch that exists already, with the card in %s", (status, message) => {
    const { gh, calls } = fakeGh(repository(status));
    const gits: string[][] = [];
    const given: Deps = {
      gh,
      git: (args) => {
        gits.push([...args]);
        return ok("");
      },
    };
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([`Could not start #7: ${message}`]);
    expect(edits(calls)).toEqual([]);
    expect(gits.map((args) => args[0])).toEqual(["check-ref-format", "rev-parse"]);
  });

  it("refuses a branch that exists already plainly when the issue is on no board", () => {
    const rules = repository("Ready");
    rules[2] = [["graphql", "projectItems"], issueCards()];
    const { gh } = fakeGh(rules);
    const output = recorder();
    const given: Deps = { gh, git: () => ok("") };
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual(["Could not start #7: chore/7-tidy exists already"]);
  });

  it("refuses a branch that exists already plainly when the card cannot be read", () => {
    const { gh } = fakeGh([[["repo", "nameWithOwner"], failed("offline")]]);
    const output = recorder();
    expect(
      runCommand(["node", "start-work", "7", "chore/7-tidy"], { gh, git: () => ok("") }, output)
    ).toBe(1);
    expect(output.errs).toEqual(["Could not start #7: chore/7-tidy exists already"]);
  });

  it("makes the branch alone, and says so, when the issue is on no board with Ready and In Progress", () => {
    const rules = repository("Ready");
    rules[2] = [["graphql", "projectItems"], issueCards()];
    const { given, calls, gits } = deps(rules);
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(0);
    expect(output.outs).toEqual([
      "#7 is on no board with Ready and In Progress: the board was skipped",
      "On chore/7-tidy, from origin/main",
    ]);
    expect(gits.at(-1)).toEqual(["switch", "--quiet", "-c", "chore/7-tidy", "origin/main"]);
    expect(edits(calls)).toEqual([]);
  });

  it.each(["INSUFFICIENT_SCOPES", "Resource not accessible by integration"])(
    "makes the branch alone when the token cannot read projects: %s",
    (denial) => {
      const rules = repository("Ready");
      rules[2] = [["graphql", "projectItems"], failed(denial)];
      rules.push([
        [ISSUE_QUERY, "number=7"],
        ok({ data: { repository: { issue: { number: 7 } } } }),
      ]);
      const { given, calls, gits } = deps(rules);
      const output = recorder();
      expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(0);
      expect(calls.some((call) => call.join(" ").includes(ISSUE_QUERY))).toBe(true);
      expect(output.outs[0]).toBe(
        "#7's board could not be read: the token cannot read projects (gh auth refresh -s project, or Projects access in a fine-grained token's settings): the board was skipped"
      );
      expect(gits.at(-1)).toEqual(["switch", "--quiet", "-c", "chore/7-tidy", "origin/main"]);
    }
  );

  it("stops on any other failure to read the board, making no branch", () => {
    const rules = repository("Ready");
    rules[2] = [["graphql", "projectItems"], failed("offline")];
    const { given, gits } = deps(rules);
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs[0]).toContain("offline");
    expect(gits.some((args) => args[0] === "switch")).toBe(false);
  });

  it("makes no branch for an issue that does not exist when the token cannot read projects", () => {
    const rules = repository("Ready");
    rules[2] = [["graphql", "projectItems"], failed("INSUFFICIENT_SCOPES")];
    rules.push([
      [ISSUE_QUERY, "number=7"],
      failed("gh: Could not resolve to an Issue with the number of 7."),
    ]);
    const { given, gits } = deps(rules);
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual(["Could not start #7: example/project has no issue #7"]);
    expect(gits.some((args) => args[0] === "switch")).toBe(false);
  });

  it("writes out control characters in the default branch's name", () => {
    const rules = repository("Ready");
    rules[1] = [["defaultBranchRef"], ok("ma\u001bin\n")];
    const { given } = deps(rules);
    const output = recorder();
    runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output);
    expect(output.outs.at(-1)).toBe("On chore/7-tidy, from origin/ma\\u{1b}in");
  });

  it.each([
    [
      "a name git refuses",
      "check-ref-format",
      failed("bad"),
      "git takes no branch named chore/7-tidy",
    ],
    [
      "changes to tracked files",
      "status",
      ok(" M a.ts\n"),
      "tracked files have changes; commit or stash them first",
    ],
  ])("refuses %s before moving anything", (_, command, answer, message) => {
    const { given, calls } = deps(repository("Backlog"), (args) =>
      args[0] === command ? answer : ok("")
    );
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([`Could not start #7: ${message}`]);
    expect(calls).toEqual([]);
  });

  it("refuses a branch that exists already on origin", () => {
    const { given, calls } = deps(repository("Backlog"), (args) =>
      args[0] === "ls-remote" ? ok("abc\trefs/heads/chore/7-tidy\n") : ok("")
    );
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual(["Could not start #7: chore/7-tidy exists already on origin"]);
    expect(calls).toEqual([]);
  });

  it("puts the card back when the branch cannot be made", () => {
    const { given, calls } = deps(repository("Backlog"), (args) =>
      args[0] === "switch" ? failed("would be overwritten") : ok("")
    );
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([
      "Could not start #7: git switch failed: would be overwritten; the card is back in Backlog",
    ]);
    expect(edits(calls)).toEqual(["R", "IP", "B"]);
  });

  it("clears the status of a card that had none when a move fails", () => {
    const rules = repository(null);
    rules[3] = [
      ["project", "item-edit"],
      [ok("{}"), failed("forbidden"), ok("{}")],
    ];
    const { given, calls } = deps(rules);
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([
      "Could not start #7: gh project item-edit failed: forbidden; the card is back in no status",
    ]);
    expect(edits(calls)).toEqual(["R", "IP", "--clear"]);
  });

  it("leaves the card alone when its first move fails", () => {
    const rules = repository("Ready");
    rules[3] = [["project", "item-edit"], failed("forbidden")];
    const { given, gits } = deps(rules);
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual(["Could not start #7: gh project item-edit failed: forbidden"]);
    expect(gits.some((args) => args[0] === "switch")).toBe(false);
  });

  it("says what failed first when the card cannot go back either", () => {
    const rules = repository("Backlog");
    rules[3] = [
      ["project", "item-edit"],
      [ok("{}"), ok("{}"), failed("locked")],
    ];
    const { given } = deps(rules, (args) => (args[0] === "switch" ? failed("x") : ok("")));
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([
      "Could not start #7: git switch failed: x, and the card could not go back to Backlog: gh project item-edit failed: locked",
    ]);
  });

  it("leaves the card where it was when the fetch fails", () => {
    const { given, calls } = deps(repository("Backlog"), (args) =>
      args[0] === "fetch" ? failed("offline") : ok("")
    );
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual(["Could not start #7: git fetch failed: offline"]);
    expect(calls.filter((call) => call[1] === "item-edit")).toEqual([]);
  });

  it.each([[[]], [["x", "b"]], [["7", "-b"]], [["7", "b", "c"]]])(
    "prints its usage for %j",
    (args) => {
      const output = recorder();
      expect(runCommand(["node", "start-work", ...args], deps([]).given, output)).toBe(1);
      expect(output.errs).toEqual([USAGE]);
    }
  );
});

describe("the defaults", () => {
  it("runs GitHub's CLI and git, and runs on this process's arguments", async () => {
    expect(defaultDeps.git(["--version"]).stdout).toMatch(/^git version/);
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "start-work"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});
