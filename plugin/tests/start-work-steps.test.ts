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
      ["config", "branch.chore/7-tidy.workbench-issue", "7"],
      ["switch", "--quiet", "-c", "chore/7-tidy", "origin/main"],
    ]);
    expect(output.outs).toEqual([
      "#7 on Board 0: Ready",
      "#7 on Board 0: In Progress",
      "On chore/7-tidy, from origin/main",
    ]);
  });

  it("resumes on its own branch with the edits made there, and refuses edits from another", () => {
    const gits: string[][] = [];
    const resumed = (current: string) => {
      const { gh } = fakeGh(repository("In Progress"));
      const answers: Record<string, string> = {
        branch: `${current}\n`,
        status: " M a.ts\n",
        config: "7\n",
      };
      const given: Deps = {
        gh,
        git: (args) => {
          gits.push([...args]);
          return ok(answers[args[0] as string] ?? "");
        },
      };
      const output = recorder();
      return [runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output), output.errs];
    };
    expect(resumed("chore/7-tidy")).toEqual([0, []]);
    // Only reads, then the switch: nothing that could set the edits aside.
    expect(gits.map((args) => args.slice(0, 2).join(" "))).toEqual([
      "check-ref-format --branch",
      "rev-parse --verify",
      "branch --show-current",
      "config --get",
      "switch --quiet",
    ]);
    expect(resumed("main")).toEqual([
      1,
      ["Could not start #7: tracked files have changes; commit or stash them first"],
    ]);
  });

  it.each([
    ["none", ""],
    ["another issue's", "17\n"],
  ])("resumes no branch with %s mark, whatever its name, and asks GitHub nothing", (_, mark) => {
    const { gh, calls } = fakeGh(repository("In Progress"));
    const output = recorder();
    const given: Deps = { gh, git: (args) => ok(args[0] === "config" ? mark : "") };
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([
      "Could not start #7: chore/7-tidy exists already, and start-work did not make it for #7",
    ]);
    expect(calls).toEqual([]);
  });

  it("refuses a branch that exists already while the card is not in In Progress", () => {
    const { gh, calls } = fakeGh(repository("Ready"));
    const output = recorder();
    const given: Deps = { gh, git: (args) => ok(args[0] === "config" ? "7\n" : "") };
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([
      "Could not start #7: chore/7-tidy exists already, and #7 is not in In Progress",
    ]);
    expect(edits(calls)).toEqual([]);
  });

  it("says a start that finished is started, and switches to its branch", () => {
    const { gh, calls } = fakeGh(repository("In Progress"));
    const gits: string[][] = [];
    const given: Deps = {
      gh,
      git: (args) => {
        gits.push([...args]);
        return ok(args[0] === "config" ? "7\n" : "");
      },
    };
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(0);
    expect(output.outs).toEqual([
      "#7 is in In Progress on Board 0, and chore/7-tidy exists: already started",
      "On chore/7-tidy",
    ]);
    expect(gits.at(-1)).toEqual(["switch", "--quiet", "chore/7-tidy"]);
    expect(gits.some((args) => args[0] === "ls-remote" || args[0] === "fetch")).toBe(false);
    expect(edits(calls)).toEqual([]);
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

  it.each([
    ["Backlog", ["R", "IP", "B"]],
    ["In Progress", []],
  ])("takes the mark away when the branch cannot be made, from %s", (status, expected) => {
    const { given, calls, gits } = deps(repository(status), (args) =>
      args[0] === "switch" ? failed("would be overwritten") : ok("")
    );
    runCommand(["node", "start-work", "7", "chore/7-tidy"], given, recorder());
    expect(gits.at(-1)).toEqual(["config", "--unset", "branch.chore/7-tidy.workbench-issue"]);
    expect(edits(calls)).toEqual(expected);
  });

  it("makes no branch when the mark cannot be written, and puts the card back", () => {
    const { given, calls, gits } = deps(repository("Backlog"), (args) =>
      args[0] === "config" ? failed("locked") : ok("")
    );
    const output = recorder();
    expect(runCommand(["node", "start-work", "7", "chore/7-tidy"], given, output)).toBe(1);
    expect(output.errs).toEqual([
      "Could not start #7: git config failed: locked; the card is back in Backlog",
    ]);
    expect(gits.some((args) => args[0] === "switch")).toBe(false);
    expect(edits(calls)).toEqual(["R", "IP", "B"]);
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
