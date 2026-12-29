/**
 * Opening an issue: its label and Issue Type, and onto the board by the board's
 * auto-add or onto the repository's one board, with GitHub's CLI stood in for.
 *
 * decisions/053-plugin.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { type Deps, defaultDeps, runCommand, startCommand, USAGE } from "../open-issue-steps.ts";
import { failed, fakeGh, issueCards, ok, type Rule, recorder, STATUS_FIELD } from "./gh.ts";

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
  [["repos/example/project/issues/12", "PATCH"], ok("{}")],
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
          pageInfo: { hasNextPage: false },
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
    expect(calls.find((call) => call.includes("PATCH"))).toEqual([
      "api",
      "repos/example/project/issues/12",
      "-X",
      "PATCH",
      "-f",
      "type=Task",
    ]);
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
    expect(calls.find((call) => call[1] === "item-edit")).toEqual([
      "project",
      "item-edit",
      "--id",
      "C9",
      "--project-id",
      "P0",
      "--field-id",
      "F1",
      "--single-select-option-id",
      "B",
    ]);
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
      "Opened https://github.com/example/project/issues/12, but example/project has 2 boards, so the issue was put on none; finish it there, and do not open it again",
    ]);
  });

  it("says so when the repository has more boards than one read holds", () => {
    const answer = JSON.parse(boards("A").stdout);
    answer.data.repository.projectsV2.pageInfo.hasNextPage = true;
    const { output } = run([
      ...opened,
      [["graphql", "projectItems"], issueCards()],
      [["graphql", "projectsV2"], ok(answer)],
    ]);
    expect(output.errs[0]).toContain("but example/project has more boards than one read holds");
  });

  it("says the issue was opened when GitHub's CLI answers no issue's address", () => {
    const { code, output } = run([[["issue", "create"], ok("done\n")], ...opened]);
    expect([code, output.errs]).toEqual([
      1,
      [
        "Opened done, but GitHub's CLI answered no issue's address; finish it there, and do not open it again",
      ],
    ]);
  });

  it("says why it could not open the issue", () => {
    const { code, output } = run([[["issue", "create"], failed("no such label")], ...opened]);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "Could not open the issue: gh issue create failed: no such label; GitHub may have opened it all the same, so look before trying again",
    ]);
  });

  it("adds the issue to no board that has no Backlog", () => {
    const answer = JSON.parse(boards("Work").stdout);
    answer.data.repository.projectsV2.nodes[1].field = {
      id: "F2",
      options: [{ id: "T", name: "Todo" }],
    };
    const { output, calls } = run([
      ...opened,
      [["graphql", "projectItems"], issueCards()],
      [["graphql", "projectsV2"], ok(answer)],
      [
        ["graphql", "addProjectV2ItemById"],
        ok({ data: { addProjectV2ItemById: { item: { id: "C9" } } } }),
      ],
    ]);
    expect(output.errs[0]).toContain(
      "but the board Work has no status Backlog, so the issue was put on none"
    );
    expect(calls.some((call) => call.join(" ").includes("addProjectV2ItemById"))).toBe(false);
  });

  it("leaves a card alone on a board with no Backlog", () => {
    const answer = JSON.parse(issueCards(null).stdout);
    answer.data.repository.issue.projectItems.nodes[0].project.field = {
      id: "F2",
      options: [{ id: "T", name: "Todo" }],
    };
    const { output, calls } = run([...opened, [["graphql", "projectItems"], ok(answer)]]);
    expect(calls.some((call) => call[1] === "item-edit")).toBe(false);
    expect(output.outs.at(-1)).toBe("On Board 0 in no status");
  });

  it("puts every card a board gave no status in Backlog", () => {
    const { output, calls } = run([
      ...opened,
      [["graphql", "projectItems"], issueCards(null, "Ready")],
    ]);
    expect(calls.filter((call) => call[1] === "item-edit")).toEqual([
      [
        "project",
        "item-edit",
        "--id",
        "C0",
        "--project-id",
        "P0",
        "--field-id",
        "F1",
        "--single-select-option-id",
        "B",
      ],
    ]);
    expect(output.outs.slice(1)).toEqual(["On Board 0 in Backlog", "On Board 1 in Ready"]);
  });

  it.each([
    [["story", "t", "b.md"]],
    [["constructor", "t", "b.md"]],
    [["bug", " ", "b.md"]],
    [["bug", "t"]],
    [["bug", "t", ".env"]],
  ])("prints its usage for %j", (args) => {
    const { code, output } = run([], args);
    expect([code, output.errs]).toEqual([1, [USAGE]]);
  });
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
