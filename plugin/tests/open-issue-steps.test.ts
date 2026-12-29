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
 * What a koodauspaja repository has, answered unless a case says otherwise:
 * the kinds' labels and `docs`, an organisation with the three Issue Types,
 * and one board.
 *
 * decisions/061-plugin-anywhere.md
 */
const present: Rule[] = [
  [["repos/example/project/labels"], ok("enhancement\nChore\nbug\ndocs\n")],
  [["repos/example/project", ".owner.type"], ok("Organization\n")],
  [["orgs/example/issue-types"], ok("Task\nBug\nFeature\n")],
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
  const { gh, calls } = fakeGh([
    ...rules,
    ...present,
    [["graphql", "projectsV2"], boards("Board 0")],
  ]);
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

  it("leaves the issue on no board, and says why, when two boards and neither added it", () => {
    const { code, output } = run([
      ...opened,
      [["graphql", "projectItems"], issueCards()],
      [["graphql", "projectsV2"], boards("A", "B")],
    ]);
    expect(code).toBe(0);
    expect(output.outs.at(-1)).toBe(
      "On no board: the repository has 2 boards and none added it; put it on the right one"
    );
  });

  it("opens nothing when the repository has more boards than one read holds", () => {
    const answer = JSON.parse(boards("A").stdout);
    answer.data.repository.projectsV2.pageInfo.hasNextPage = true;
    const { code, output, calls } = run([
      ...opened,
      [["graphql", "projectItems"], issueCards()],
      [["graphql", "projectsV2"], ok(answer)],
    ]);
    expect(output.errs).toEqual([
      "Could not open the issue: example/project has more boards than one read holds",
    ]);
    expect(code).toBe(1);
    expect(calls.some((call) => call[1] === "create")).toBe(false);
  });

  it("opens the issue on no board after a brief look, in a repository with none linked", () => {
    const { code, output, waits, calls } = run([
      ...opened,
      [["graphql", "projectsV2"], boards()],
      [["graphql", "projectItems"], issueCards()],
    ]);
    expect(code).toBe(0);
    expect(calls.some((call) => call[1] === "create")).toBe(true);
    expect(output.outs.at(-1)).toBe("On no board: the repository has none with a Status field");
    expect(waits()).toBe(1);
  });

  it("finds the issue a board not linked to the repository added, and puts it in Backlog", () => {
    const { code, output, calls, waits } = run([
      ...opened,
      [["graphql", "projectsV2"], boards()],
      [
        ["graphql", "projectItems"],
        [issueCards(), issueCards(null)],
      ],
    ]);
    expect(code).toBe(0);
    expect(output.outs.at(-1)).toBe("On Board 0 in Backlog");
    expect(calls.filter((call) => call[1] === "item-edit").map((call) => call.at(-1))).toEqual([
      "B",
    ]);
    expect(calls.some((call) => call.join(" ").includes("addProjectV2ItemById"))).toBe(false);
    expect(waits()).toBe(1);
  });

  it("opens the issue on no board when the token cannot read projects, and says how to grant it", () => {
    for (const denial of [
      "Resource not accessible by integration",
      "gh: INSUFFICIENT_SCOPES: requires read:project",
      "Resource not accessible by personal access token",
    ]) {
      const { code, output, calls } = run([...opened, [["graphql", "projectsV2"], failed(denial)]]);
      expect(code).toBe(0);
      expect(calls.some((call) => call[1] === "create")).toBe(true);
      expect(output.outs.at(-1)).toBe(
        "Board not read: the token cannot read projects (gh auth refresh -s project, or Projects access in a fine-grained token's settings); a board's auto-add may still have added it"
      );
    }
  });

  it("opens nothing when listing the organisation's Issue Types is rate limited", () => {
    const limited = failed("You have exceeded a secondary rate limit (HTTP 403)");
    const { code, calls } = run([[["orgs/example/issue-types"], limited], ...opened]);
    expect(code).toBe(1);
    expect(calls.some((call) => call[1] === "create")).toBe(false);
  });

  it("opens nothing when reading the organisation's Issue Types fails otherwise", () => {
    const { code, output, calls } = run([
      [["orgs/example/issue-types"], failed("HTTP 502")],
      ...opened,
    ]);
    expect(code).toBe(1);
    expect(output.errs).toEqual(["Could not open the issue: gh api --paginate failed: HTTP 502"]);
    expect(calls.some((call) => call[1] === "create")).toBe(false);
  });

  it("still sets the Issue Type when the organisation's types cannot be listed", () => {
    const { code, output, calls } = run([
      [["orgs/example/issue-types"], failed("Resource not accessible by integration (HTTP 403)")],
      ...opened,
      [["graphql", "projectItems"], issueCards("Backlog")],
    ]);
    expect(code).toBe(0);
    expect(calls.find((call) => call.includes("PATCH"))?.at(-1)).toBe("type=Task");
    expect(output.outs[0]).toBe("Opened https://github.com/example/project/issues/12 as a Task");
  });

  it("opens the issue without its Issue Type when the types cannot be listed and setting one is refused", () => {
    const { code, output } = run([
      [["orgs/example/issue-types"], failed("HTTP 404")],
      [
        ["repos/example/project/issues/12", "PATCH"],
        failed("Resource not accessible by integration (HTTP 403)"),
      ],
      ...opened,
      [["graphql", "projectItems"], issueCards("Backlog")],
    ]);
    expect(code).toBe(0);
    expect(output.outs.slice(0, 2)).toEqual([
      "Opened https://github.com/example/project/issues/12",
      "Without the Issue Type Task: the organisation's Issue Types could not be read: gh api --paginate failed: HTTP 404, and setting it was refused: gh api repos/example/project/issues/12 failed: Resource not accessible by integration (HTTP 403)",
    ]);
  });

  it.each([
    "HTTP 502",
    "You have exceeded a secondary rate limit (HTTP 403)",
    "You have triggered an abuse detection mechanism (HTTP 403)",
    "This resource is not accessible right now (HTTP 403)",
    "Not Found (HTTP 404)",
  ])("fails, naming the opened issue, when setting an unlisted type fails by %j", (failure) => {
    const { code, output } = run([
      [["orgs/example/issue-types"], failed("HTTP 404")],
      [["repos/example/project/issues/12", "PATCH"], failed(failure)],
      ...opened,
    ]);
    expect(code).toBe(1);
    expect(output.errs[0]).toContain("Opened https://github.com/example/project/issues/12, but");
    expect(output.errs[0]).toContain(failure);
  });

  it("says the issue was opened when GitHub refuses a type the organisation listed", () => {
    const { code, output } = run([
      [["repos/example/project/issues/12", "PATCH"], failed("HTTP 422")],
      ...opened,
    ]);
    expect(code).toBe(1);
    expect(output.errs[0]).toContain("Opened https://github.com/example/project/issues/12, but");
  });

  it("leaves out the labels the repository lacks, matching names without case, and says which", () => {
    const { code, output, calls } = run(
      [
        ...opened,
        [["repos/example/project/labels"], ok("Chore\n")],
        [["graphql", "projectItems"], issueCards("Backlog")],
      ],
      ["chore", "Tidy", "body.md", "docs", "ui"]
    );
    expect(calls.find((call) => call[1] === "create")?.slice(-2)).toEqual(["--label", "chore"]);
    expect(output.outs).toContain("Without the label docs: the repository has no such label");
    expect(output.outs).toContain("Without the label ui: the repository has no such label");
    expect(code).toBe(0);
  });

  it("reads only the Issue Types the organisation has turned on", () => {
    const { calls } = run([...opened, [["graphql", "projectItems"], issueCards("Backlog")]]);
    const read = calls.find((call) => call.some((arg) => arg.includes("issue-types")));
    expect(read?.at(-1)).toBe(".[] | select(.is_enabled != false) | .name");
  });

  it("sets the Issue Type as the organisation spells it, matching it without case", () => {
    const { calls } = run([
      [["orgs/example/issue-types"], ok("task\n")],
      ...opened,
      [["graphql", "projectItems"], issueCards("Backlog")],
    ]);
    expect(calls.find((call) => call.includes("PATCH"))?.at(-1)).toBe("type=task");
  });

  it("opens the issue with no labels at all when the repository has none of them", () => {
    const { code, output, calls } = run([
      ...opened,
      [["repos/example/project/labels"], ok("")],
      [["graphql", "projectItems"], issueCards("Backlog")],
    ]);
    expect(code).toBe(0);
    expect(calls.find((call) => call[1] === "create")).not.toContain("--label");
    expect(output.outs).toContain("Without the label chore: the repository has no such label");
    expect(output.outs).toContain("Without the label docs: the repository has no such label");
  });

  it.each([
    [
      "a person's repository",
      [[["repos/example/project", ".owner.type"], ok("User\n")]] as Rule[],
      "Issue Types are an organisation's, and this repository's owner is a person",
    ],
    [
      "an organisation without the type",
      [[["orgs/example/issue-types"], ok("Bug\nFeature\n")]] as Rule[],
      "the organisation has no Issue Type Task",
    ],
  ])("opens the issue without its Issue Type in %s, and says why", (_, rules, why) => {
    const { code, output, calls } = run([
      ...rules,
      ...opened,
      [["graphql", "projectItems"], issueCards("Backlog")],
    ]);
    expect(code).toBe(0);
    expect(calls.some((call) => call.includes("PATCH"))).toBe(false);
    expect(output.outs.slice(0, 2)).toEqual([
      "Opened https://github.com/example/project/issues/12",
      `Without the Issue Type Task: ${why}`,
    ]);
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
    expect(output.outs.at(-1)).toBe("On no board: the board Work has no status Backlog");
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
