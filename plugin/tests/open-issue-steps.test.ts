/**
 * Opening an issue: its label and Issue Type, and onto the board by the board's
 * auto-add or onto the repository's one board, with GitHub's CLI stood in for.
 *
 * decisions/053-plugin.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { type Deps, defaultDeps, runCommand, startCommand, USAGE } from "../open-issue-steps.ts";
import { fakeGh, issueCards, ok, type Rule, recorder, STATUS_FIELD } from "./gh.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * The rules every case shares: the repository, the new issue, and its type.
 *
 * decisions/053-plugin.md
 */
const opened: Rule[] = [
  [["repo", "nameWithOwner"], ok("example/project\n")],
  [["issue", "create"], ok("https://github.com/example/project/issues/12\n")],
  [["issues/12", "PATCH"], ok("{}")],
  [["project", "item-edit"], ok("{}")],
];

/**
 * The GraphQL answer listing the repository's boards.
 *
 * decisions/053-plugin.md
 */
const boards = (...titles: string[]) =>
  ok({
    data: {
      repository: {
        projectsV2: {
          nodes: [
            { id: "PX", title: "Notes", field: null },
            ...titles.map((title, index) => ({ id: `P${index}`, title, field: STATUS_FIELD })),
          ],
        },
      },
    },
  });

/**
 * Runs the command on `rules` with `args`, counting its waits.
 *
 * decisions/053-plugin.md
 */
function run(rules: Rule[], args = ["chore", "Tidy the docs", "body.md", "docs"]) {
  const { gh, calls } = fakeGh(rules);
  let waits = 0;
  const given: Deps = { gh, sleep: () => waits++ };
  const output = recorder();
  const code = runCommand(["node", "open-issue", ...args], given, output);
  return { code, output, calls, waits: () => waits };
}

describe("runCommand", () => {
  it("opens the issue with its label and type, and finds it put on the board", () => {
    const { code, output, calls, waits } = run([
      ...opened,
      [
        ["graphql", "projectItems"],
        [issueCards(), issueCards("Backlog")],
      ],
    ]);
    expect(code).toBe(0);
    expect(calls.find((call) => call[1] === "create")).toEqual([
      "issue",
      "create",
      "--repo",
      "example/project",
      "--title",
      "Tidy the docs",
      "--body-file",
      "body.md",
      "--label",
      "chore,docs",
    ]);
    expect(calls.find((call) => call.includes("PATCH"))?.at(-1)).toBe("type=Task");
    expect(output.outs).toEqual([
      "Opened https://github.com/example/project/issues/12 as a Task",
      "On Board 0 in Backlog",
    ]);
    expect(waits()).toBe(1);
  });

  it("puts it on the repository's one board in Backlog when nothing did", () => {
    const { code, output, calls, waits } = run(
      [
        ...opened,
        [["graphql", "projectItems"], issueCards()],
        [["graphql", "projectsV2"], boards("Work")],
        [
          ["graphql", "addProjectV2ItemById"],
          ok({ data: { addProjectV2ItemById: { item: { id: "C9" } } } }),
        ],
      ],
      ["feature", "Add a page", "body.md"]
    );
    expect(code).toBe(0);
    expect(calls.find((call) => call.includes("PATCH"))?.at(-1)).toBe("type=Feature");
    expect(calls.find((call) => call[1] === "item-edit")).toContain("C9");
    expect(output.outs.at(-1)).toBe("On Work in Backlog");
    expect(waits()).toBe(4);
  });

  it("says so when the repository has no single board to put it on", () => {
    const { code, output } = run([
      ...opened,
      [["graphql", "projectItems"], issueCards()],
      [["graphql", "projectsV2"], boards("A", "B")],
    ]);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "Could not open the issue: example/project has 2 boards, so the issue was put on none",
    ]);
  });

  it("reports a card with no status as such", () => {
    const { output } = run([...opened, [["graphql", "projectItems"], issueCards(null)]]);
    expect(output.outs.at(-1)).toBe("On Board 0 in no status");
  });

  it.each([[["story", "t", "b"]], [["bug", " ", "b"]], [["bug", "t"]]])(
    "prints its usage for %j",
    (args) => {
      const { code, output } = run([], args);
      expect([code, output.errs]).toEqual([1, [USAGE]]);
    }
  );
});

describe("the defaults", () => {
  it("waits, and runs on this process's arguments", async () => {
    const started = Date.now();
    defaultDeps.sleep(20);
    expect(Date.now() - started).toBeGreaterThanOrEqual(15);
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "open-issue"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});
