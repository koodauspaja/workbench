/**
 * Setting a new project up on GitHub: each step on a fresh repository, on one
 * set up already, and where GitHub's plan refuses it, with GitHub's CLI stood in.
 *
 * decisions/073-new-project-github.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { COPIED, TEMPLATED } from "../new-project-files-plan.ts";
import { RULESET, STATUS_OPTIONS } from "../new-project-plan.ts";
import { runCommand, startCommand, USAGE } from "../new-project-steps.ts";
import { failed, fakeGh, ok, type Rule, recorder } from "./gh.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * The repository every test sets up.
 *
 * decisions/073-new-project-github.md
 */
const REPO = "example/project";

/**
 * A default branch with every shared file, so the files step only says so.
 *
 * decisions/074-new-project-files.md
 */
const filesThere = (): Rule[] => [
  [["commits/HEAD"], ok("c1 t1\n")],
  [
    ["git/trees/c1"],
    ok(`${[...COPIED, ...TEMPLATED, "package.json", "package-lock.json"].join("\n")}\n`),
  ],
];

/**
 * GitHub with nothing yet: no repository, so nothing of it either. Specific
 * rules come first, the stand-in taking the first that matches.
 *
 * decisions/073-new-project-github.md
 */
const fresh = (): Rule[] => [
  ...filesThere(),
  [["repo", "view"], failed("Could not resolve to a Repository")],
  [["repo", "create"], ok(`https://github.com/${REPO}\n`)],
  [
    ["-X PATCH --input"],
    ok({
      security_and_analysis: {
        secret_scanning: { status: "enabled" },
        secret_scanning_push_protection: { status: "enabled" },
      },
    }),
  ],
  [["-X PATCH"], ok("{}")],
  [["labels", "--jq"], ok("bug\nenhancement\n")],
  [["label", "create"], ok("")],
  [
    ["graphql", "projectsV2"],
    ok({ data: { repository: { projectsV2: { pageInfo: { hasNextPage: false }, nodes: [] } } } }),
  ],
  [["project", "create"], ok({ id: "P1", number: 3 })],
  [["project", "link"], ok("")],
  [
    ["graphql", "node(id"],
    ok({
      data: {
        node: {
          public: false,
          field: {
            id: "F",
            options: [
              { id: "t", name: "Todo" },
              { id: "p", name: "In Progress" },
              { id: "d", name: "Done" },
            ],
          },
          views: { nodes: [{ id: "V", name: "View 1", layout: "TABLE_LAYOUT" }] },
        },
      },
    }),
  ],
  [["graphql", "--input"], ok("{}")],
  [["updateProjectV2View"], ok({ data: {} })],
  [["updateProjectV2("], ok({ data: {} })],
  [["rulesets", "--jq"], ok("")],
  [["rulesets", "-X POST"], ok("{}")],
  [["actions/variables"], ok("")],
  [["api", "user"], ok("someone\n")],
  [["variable", "set"], ok("")],
  [["permissions/workflow", "-X PUT"], ok("")],
  [["permissions/workflow"], ok("write\n")],
  [["fork-pr-contributor-approval", "-X PUT"], ok("")],
  [
    ["fork-pr-contributor-approval"],
    [ok("first_time_contributors\n"), ok("all_external_contributors\n")],
  ],
  [[`api repos/${REPO}`], ok({ has_wiki: true, allow_merge_commit: true })],
];

/**
 * GitHub with the repository set up already, public.
 *
 * decisions/073-new-project-github.md
 */
const done = (): Rule[] => [
  ...filesThere(),
  [["repo", "view"], ok("PUBLIC\n")],
  [["labels", "--jq"], ok("bug\nchore\nenhancement\n")],
  [
    ["graphql", "projectsV2"],
    ok({
      data: {
        repository: {
          projectsV2: {
            pageInfo: { hasNextPage: false },
            nodes: [{ id: "P1", title: "Work", field: { id: "F", options: [] } }],
          },
        },
      },
    }),
  ],
  [
    ["graphql", "node(id"],
    ok({
      data: {
        node: {
          public: true,
          field: {
            id: "F",
            options: ["Backlog", "Ready", "In Progress", "In Review", "Done"].map((name) => ({
              id: name,
              name,
            })),
          },
          views: { nodes: [{ id: "V", name: "Board", layout: "BOARD_LAYOUT" }] },
        },
      },
    }),
  ],
  [["rulesets", "--jq"], ok("main\n")],
  [["actions/variables"], ok("COLLABORATOR_USERNAME\nOWNER_USERNAME\n")],
  [["fork-pr-contributor-approval"], ok("all_external_contributors\n")],
  [["permissions/workflow"], ok("read\n")],
  [
    [`api repos/${REPO}`],
    ok({
      has_wiki: false,
      allow_merge_commit: false,
      allow_squash_merge: true,
      allow_rebase_merge: true,
      delete_branch_on_merge: true,
      squash_merge_commit_title: "PR_TITLE",
      squash_merge_commit_message: "COMMIT_MESSAGES",
      security_and_analysis: {
        secret_scanning: { status: "enabled" },
        secret_scanning_push_protection: { status: "enabled" },
      },
    }),
  ],
];

/**
 * Runs the command on `rules` for a repository of `visibility`.
 *
 * decisions/073-new-project-github.md
 */
function run(rules: Rule[], visibility = "public") {
  const { gh, calls, inputs } = fakeGh(rules);
  const output = recorder();
  const code = runCommand(["node", "new-project", REPO, visibility], gh, output);
  return { code, output, calls, inputs };
}

describe("runCommand", () => {
  it("sets a fresh public repository up, step by step", () => {
    const { code, output, calls, inputs } = run(fresh());
    expect(code).toBe(0);
    expect(output.outs).toEqual([
      `Repository: created ${REPO}, public`,
      "Settings: set has_wiki, allow_merge_commit, allow_squash_merge, allow_rebase_merge, delete_branch_on_merge, squash_merge_commit_title, squash_merge_commit_message",
      "Secret scanning: turned on, with push protection",
      "Labels: created chore",
      "Ruleset: created main",
      "Variables: set OWNER_USERNAME, COLLABORATOR_USERNAME to someone",
      "Fork approval: now required for all outside collaborators",
      "Workflow token: now read-only",
      `Board: created project, linked to ${REPO}`,
      "Statuses: set Backlog, Ready, In Progress, In Review, Done",
      "View: Board, laid out as a board",
      "Visibility: the board is public, as the repository is",
      "Files: the shared files exist already",
    ]);
    expect(calls.find((call) => call[1] === "create" && call[0] === "repo")).toEqual([
      "repo",
      "create",
      REPO,
      "--public",
      "--disable-wiki",
      "--add-readme",
    ]);
    expect(calls.some((call) => call.join(" ").includes("public: true"))).toBe(true);
    const sent = (part: string) => inputs[calls.findIndex((call) => call.join(" ").includes(part))];
    expect(JSON.parse(sent("rulesets -X POST") as string)).toEqual(RULESET);
    const statuses = JSON.parse(sent("graphql --input") as string).variables;
    expect(statuses.field).toBe("F");
    expect(statuses.options.map((option: { id?: string }) => option.id)).toEqual([
      "t",
      undefined,
      "p",
      undefined,
      "d",
    ]);
    const settings = calls.find((call) => call.includes("PATCH") && !call.includes("--input"));
    expect(settings).toEqual(
      expect.arrayContaining(["-F", "has_wiki=false", "-f", "squash_merge_commit_title=PR_TITLE"])
    );
    const variables = calls.filter((call) => call[0] === "variable" && call[1] === "set");
    expect(variables.map((call) => [call[2], call.at(-1)])).toEqual([
      ["OWNER_USERNAME", "someone"],
      ["COLLABORATOR_USERNAME", "someone"],
    ]);
    expect(calls.find((call) => call.includes("PUT"))).toContain(
      "approval_policy=all_external_contributors"
    );
    expect(JSON.parse(sent("-X PATCH --input") as string)).toEqual({
      security_and_analysis: {
        secret_scanning: { status: "enabled" },
        secret_scanning_push_protection: { status: "enabled" },
      },
    });
  });

  it("changes nothing on a repository set up already, and says so for each step", () => {
    const { code, output, calls, inputs } = run(done());
    expect(code).toBe(0);
    expect(output.outs).toEqual([
      `Repository: ${REPO} exists already, public`,
      "Settings: as they should be already",
      "Secret scanning: on already, with push protection",
      "Labels: enhancement, chore, bug exist already",
      "Ruleset: main exists already",
      "Variables: OWNER_USERNAME and COLLABORATOR_USERNAME exist already",
      "Fork approval: required for all outside collaborators already",
      "Workflow token: read-only already",
      "Board: Work is linked already",
      "Statuses: Backlog, Ready, In Progress, In Review, Done already",
      "View: Board already",
      "Files: the shared files exist already",
    ]);
    const writes = calls.filter(
      (call, index) =>
        call.some((arg) =>
          ["PATCH", "POST", "PUT", "create", "set", "link", "edit"].includes(arg)
        ) || `${call.join(" ")} ${inputs[index] ?? ""}`.includes("mutation")
    );
    expect(writes).toEqual([]);
  });

  it("says what a free private repository cannot have, and goes on", () => {
    const rules = [
      [
        ["-X PATCH --input"],
        failed("gh: Secret scanning is not available for this repository. (HTTP 422)"),
      ],
      [
        ["rulesets", "--jq"],
        failed(
          "gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)"
        ),
      ],
      ...fresh(),
    ] as Rule[];
    const { code, output, calls } = run(rules, "private");
    expect(code).toBe(0);
    expect(output.outs).toContain(
      "Secret scanning: not available here, gh: Secret scanning is not available for this repository. (HTTP 422)"
    );
    expect(output.outs).toContain(
      "Ruleset: not available here, gh: Upgrade to GitHub Pro or make this repository public to enable this feature. (HTTP 403)"
    );
    expect(output.outs).toContain("Fork approval: not needed, the repository is private");
    expect(calls.some((call) => call.join(" ").includes("public: true"))).toBe(false);
  });

  it("only reports on a board someone has changed, leaving it as it is", () => {
    const changed = ok({
      data: {
        node: {
          public: false,
          field: {
            id: "F",
            options: [
              { id: "t", name: "Todo" },
              { id: "w", name: "Waiting" },
              { id: "d", name: "Done" },
            ],
          },
          views: { nodes: [{ id: "V", name: "Roadmap", layout: "ROADMAP_LAYOUT" }] },
        },
      },
    });
    const { code, output, calls, inputs } = run([[["graphql", "node(id"], changed], ...done()]);
    expect(code).toBe(0);
    expect(output.outs).toEqual(
      expect.arrayContaining([
        "Statuses: the board lacks Backlog, Ready, In Progress, In Review; it has been changed by hand, so add them in its settings",
        "View: the board has no view named Board laid out as a board; left as it is",
        "Visibility: the board is private while the repository is public; left as it is",
      ])
    );
    const sent = calls.map((call, index) => `${call.join(" ")} ${inputs[index] ?? ""}`);
    expect(sent.some((call) => call.includes("mutation"))).toBe(false);
  });

  it("finishes a board a stopped run left with its statuses set", () => {
    const half = ok({
      data: {
        node: {
          public: true,
          field: {
            id: "F",
            options: STATUS_OPTIONS.map(({ name }) => ({ id: name, name })),
          },
          views: { nodes: [{ id: "V", name: "View 1", layout: "TABLE_LAYOUT" }] },
        },
      },
    });
    const { output } = run([[["graphql", "node(id"], half], ...fresh()]);
    expect(output.outs).toEqual(
      expect.arrayContaining([
        "Statuses: Backlog, Ready, In Progress, In Review, Done already",
        "View: Board, laid out as a board",
      ])
    );
    expect(output.outs.some((line) => line.startsWith("Visibility"))).toBe(false);
  });

  it("stops on a refusal that is not the plan's, from secret scanning or a ruleset", () => {
    const scanning = [
      [["-X PATCH --input"], failed("gh: Resource not accessible by integration (HTTP 403)")],
      ...fresh(),
    ] as Rule[];
    expect(run(scanning).output.errs).toEqual([
      `Could not set up ${REPO}: gh api failed: gh: Resource not accessible by integration (HTTP 403)`,
    ]);
    const rules = [
      [["rulesets", "-X POST"], failed("gh: Validation Failed (HTTP 422)")],
      ...fresh(),
    ] as Rule[];
    expect(run(rules).code).toBe(1);
  });

  it("says a ruleset is not on the plan when GitHub refuses to create it", () => {
    const refusal =
      "gh: Upgrade to GitHub Team or make this repository public to enable this feature. (HTTP 403)";
    const rules = [[["rulesets", "-X POST"], failed(refusal)], ...fresh()] as Rule[];
    const { code, output } = run(rules);
    expect(code).toBe(0);
    expect(output.outs).toContain(`Ruleset: not available here, ${refusal}`);
  });

  it("says secret scanning is not available when GitHub accepts the change but leaves it off", () => {
    const { output } = run([[["-X PATCH --input"], ok({ id: 1 })], ...fresh()], "private");
    expect(output.outs).toContain("Secret scanning: not available here, GitHub left it off");
  });

  it("names a board it created but could not link, so a rerun does not make another", () => {
    const rules = [[["project", "link"], failed("gh: no access")], ...fresh()] as Rule[];
    const { code, output } = run(rules);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      `Could not set up ${REPO}: created board 3 but could not link it, gh: no access; link it with gh project link 3 --owner example --repo ${REPO} before running again`,
    ]);
  });

  it("stops, saying why, when GitHub refuses to make a new board public, the rest done", () => {
    const rules = [[["updateProjectV2("], failed("gh: forbidden\u001b[2J")], ...fresh()] as Rule[];
    const { code, output } = run(rules);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      `Could not set up ${REPO}: gh api graphql failed: gh: forbidden\\u{1b}[2J`,
    ]);
    expect(output.outs).toContain("Ruleset: created main");
  });

  it("never makes public a private board the repository had already", () => {
    const linked = ok({
      data: {
        repository: {
          projectsV2: {
            pageInfo: { hasNextPage: false },
            nodes: [{ id: "P1", title: "Work", field: { id: "F", options: [] } }],
          },
        },
      },
    });
    const rules = [[["graphql", "projectsV2"], linked], ...fresh()] as Rule[];
    const { output, calls } = run(rules);
    expect(output.outs).toContain(
      "Visibility: the board is private while the repository is public; left as it is"
    );
    expect(calls.some((call) => call.join(" ").includes("public: true"))).toBe(false);
  });

  it("takes a label GitHub added while the run read them as existing, and stops on other failures", () => {
    const late = failed('label with name "enhancement" already exists; use `--force` to update');
    const rules = [
      [["labels", "--jq"], ok("")],
      [["label create enhancement"], late],
      [["label create bug"], late],
      ...fresh(),
    ] as Rule[];
    expect(run(rules).output.outs).toContain("Labels: created chore");
    const refused = [
      [["labels", "--jq"], ok("")],
      [["label create"], failed("gh: Bad credentials (HTTP 401)")],
      ...fresh(),
    ] as Rule[];
    expect(run(refused).output.errs).toEqual([
      `Could not set up ${REPO}: gh label create failed: gh: Bad credentials (HTTP 401)`,
    ]);
  });

  it("says to run again when GitHub drops the fork approval it accepted", () => {
    const dropped = ok("first_time_contributors\n");
    const rules = [[["fork-pr-contributor-approval --jq"], dropped], ...fresh()] as Rule[];
    expect(run(rules).output.outs).toContain(
      "Fork approval: GitHub has not kept the change yet, as happens just after a repository is created; run the command again in a minute"
    );
  });

  it("stops, creating nothing, when reading the repository fails other than by its absence", () => {
    const rules = [
      [["repo", "view"], failed("gh: Bad credentials (HTTP 401)")],
      ...fresh(),
    ] as Rule[];
    const { code, output, calls } = run(rules);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      `Could not set up ${REPO}: gh repo view failed: gh: Bad credentials (HTTP 401)`,
    ]);
    expect(calls.some((call) => call[1] === "create")).toBe(false);
  });

  it("follows an existing repository's own visibility, not the one asked for", () => {
    const rules = [[["repo", "view"], ok("PRIVATE\n")], ...done()] as Rule[];
    const { output } = run(rules, "public");
    expect(output.outs[0]).toBe(`Repository: ${REPO} exists already, private`);
    expect(output.outs).toContain("Fork approval: not needed, the repository is private");
  });

  it("leaves the board alone when the repository has several", () => {
    const board = (id: string) => ({ id, title: id, field: { id: "F", options: [] } });
    const several = ok({
      data: {
        repository: {
          projectsV2: { pageInfo: { hasNextPage: false }, nodes: [board("A"), board("B")] },
        },
      },
    });
    const { output, calls } = run([[["graphql", "projectsV2"], several], ...done()]);
    expect(output.outs).toContain("Board: the repository has 2 boards; set the one to use by hand");
    expect(calls.some((call) => call.join(" ").includes("node(id"))).toBe(false);
  });

  it("stops, saying why, when any other step fails", () => {
    const rules = [
      [["rulesets", "--jq"], failed("gh: Bad credentials (HTTP 401)")],
      ...done(),
    ] as Rule[];
    const { code, output } = run(rules);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      `Could not set up ${REPO}: gh api failed: gh: Bad credentials (HTTP 401)`,
    ]);
  });

  it.each([
    [[]],
    [["example/project"]],
    [["not a name", "public"]],
    [["example/project", "secret"]],
    [["example/project", "public", "x"]],
  ])("prints its usage for %j", (args) => {
    const output = recorder();
    expect(runCommand(["node", "new-project", ...args], fakeGh([]).gh, output)).toBe(1);
    expect(output.errs).toEqual([USAGE]);
  });
});

describe("the defaults", () => {
  it("runs on this process's arguments", async () => {
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "new-project"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});
