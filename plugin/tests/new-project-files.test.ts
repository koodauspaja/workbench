/**
 * The new-project wizard's files: what a repository lacks, the templates filled
 * in from workbench's own files, and the pull request that adds them, with
 * GitHub's CLI and npm stood in.
 *
 * decisions/074-new-project-files.md
 */

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import type { Ran } from "../../shared/process.ts";
import {
  COPIED,
  issueBody,
  missingFiles,
  packageJson,
  render,
  TEMPLATED,
  type Workbench,
} from "../new-project-files-plan.ts";
import { type FilesDeps, files, WORKFLOW_SCOPE } from "../new-project-files-steps.ts";
import { failed, fakeGh, ok, type Rule, recorder } from "./gh.ts";

/**
 * Workbench's repository, which the plugin is installed as.
 *
 * decisions/074-new-project-files.md
 */
const root = resolve(import.meta.dirname, "../..");

/**
 * Every shared file, in the order the step writes them.
 *
 * decisions/074-new-project-files.md
 */
const ALL = [...COPIED, ...TEMPLATED, "package.json", "package-lock.json"];

/**
 * A version recorded in one of workbench's manifests.
 *
 * decisions/074-new-project-files.md
 */
const versionIn = (path: string) =>
  (JSON.parse(readFileSync(join(root, path), "utf8")) as { version: string }).version;

describe("missingFiles", () => {
  it("answers every shared file a repository lacks, and the lockfile only with package.json", () => {
    expect(missingFiles(["README.md"])).toEqual([
      ".github/ISSUE_TEMPLATE/chore.md",
      ".github/ISSUE_TEMPLATE/config.yml",
      ".github/PULL_REQUEST_TEMPLATE.md",
      ".sourcery.yaml",
      ".gitignore",
      ".nvmrc",
      ".npmrc",
      ".github/ISSUE_TEMPLATE/feature.md",
      ".github/ISSUE_TEMPLATE/bug.md",
      "CLAUDE.md",
      "biome.json",
      "tsconfig.json",
      "vitest.config.ts",
      "renovate.json",
      "sonar-project.properties",
      ".github/workflows/ci.yml",
      ".github/workflows/pull-request-text.yml",
      "package.json",
      "package-lock.json",
    ]);
    expect(missingFiles([...ALL])).toEqual([]);
    expect(missingFiles(["package.json", ".nvmrc"])).not.toContain("package-lock.json");
    expect(missingFiles(["package.json", ".nvmrc"])).not.toContain(".nvmrc");
  });
});

describe("render", () => {
  it("fills each key in, leaving a workflow's expressions alone", () => {
    const expression = ["$", "{{ github.ref }}"].join("");
    expect(render(`{{a}}-${expression}-{{a}}`, { a: "x" })).toBe(`x-${expression}-x`);
  });

  it("refuses a key with no value", () => {
    expect(() => render("{{missing}}", {})).toThrow("a template names {{missing}}");
  });
});

describe("packageJson", () => {
  const workbench = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as Workbench;

  it("runs verify on workbench's tools at its versions, and the presets and checks as released", () => {
    const made = JSON.parse(
      packageJson("_My-Project", workbench, { presets: "1.0.0", checks: "2.0.0" })
    );
    expect(made.name).toBe("my-project");
    expect(made.packageManager).toBe(workbench.packageManager);
    expect(made.scripts.verify).toBe(
      "npm run lint && npm run typecheck && npm run test:unit && npm run test:shuffle"
    );
    expect(made.devDependencies).toEqual({
      "@biomejs/biome": workbench.devDependencies["@biomejs/biome"],
      "@koodauspaja/checks": "2.0.0",
      "@koodauspaja/presets": "1.0.0",
      "@types/node": workbench.devDependencies["@types/node"],
      "@vitest/coverage-v8": workbench.devDependencies["@vitest/coverage-v8"],
      typescript: workbench.devDependencies.typescript,
      vitest: workbench.devDependencies.vitest,
    });
  });

  it("refuses when workbench lacks a tool", () => {
    const without = { ...workbench, devDependencies: {} };
    expect(() => packageJson("p", without, { presets: "1", checks: "1" })).toThrow(
      "workbench's package.json has no @biomejs/biome"
    );
  });
});

describe("issueBody", () => {
  it("lists the files, with no box for the issue-boxes check to fail on", () => {
    const body = issueBody(["a.md", "b.json"]);
    expect(body).toContain("- `a.md`\n- `b.json`");
    expect(body).not.toContain("[ ]");
  });
});

/**
 * The repository every test sets up.
 *
 * decisions/074-new-project-files.md
 */
const REPO = "example/project";

/**
 * A default branch with only `paths`, no setup issue and no pull request yet.
 * Specific rules come first, the stand-in taking the first that matches.
 *
 * decisions/074-new-project-files.md
 */
const fresh = (paths = ["README.md"]): Rule[] => [
  [["commits/HEAD"], ok("c1 t1\n")],
  [["git/trees", "-X POST"], ok({ sha: "t2" })],
  [["git/trees/t1"], ok(JSON.stringify(paths))],
  [["--jq", ".default_branch"], ok("trunk\n")],
  [["issue", "list"], ok("[]")],
  [["issue", "create"], ok(`https://github.com/${REPO}/issues/7\n`)],
  [["issues/7", "PATCH"], ok("{}")],
  [["pr", "list"], ok("\n")],
  [["commits/ci--v"], ok("abc123\n")],
  [["git/commits"], ok({ sha: "c2" })],
  [["git/refs"], ok({})],
  [["pr", "create"], ok(`https://github.com/${REPO}/pull/8\n`)],
];

/**
 * npm stood in: writes a lockfile into the folder it is given, and keeps its
 * arguments.
 *
 * decisions/074-new-project-files.md
 */
function fakeNpm(answer: Ran = ok("")): FilesDeps & { args: string[][] } {
  const args: string[][] = [];
  const npm = (given: readonly string[], folder: string) => {
    args.push([...given]);
    if (answer.ok) writeFileSync(join(folder, "package-lock.json"), '{ "lockfileVersion": 3 }\n');
    return answer;
  };
  return { npm, root, args };
}

/**
 * Runs the step on `rules`.
 *
 * decisions/074-new-project-files.md
 */
function run(rules: Rule[], deps = fakeNpm()) {
  const { gh, calls, inputs } = fakeGh(rules);
  const output = recorder();
  files(gh, output, REPO, deps);
  const sent = (part: string) =>
    JSON.parse(inputs[calls.findIndex((call) => call.join(" ").includes(part))] as string);
  return { output, calls, sent, deps };
}

describe("files", () => {
  it("opens the setup issue and a pull request adding every file a new repository lacks", () => {
    const { output, calls, sent, deps } = run(fresh());
    expect(output.outs).toEqual([
      `Files: opened https://github.com/${REPO}/issues/7`,
      `Files: opened https://github.com/${REPO}/pull/8, adding ${ALL.join(", ")}`,
    ]);
    const tree = sent("git/trees -X POST") as {
      base_tree: string;
      tree: { path: string; content: string }[];
    };
    expect(tree.base_tree).toBe("t1");
    expect(tree.tree.map((entry) => entry.path)).toEqual(ALL);
    const content = (path: string) => tree.tree.find((entry) => entry.path === path)?.content;
    expect(content(".nvmrc")).toBe(readFileSync(join(root, ".nvmrc"), "utf8"));
    expect(content(".github/workflows/ci.yml")).toContain(
      `shared-ci.yml@abc123 # ci--v${versionIn("ci/ci.json")}`
    );
    expect(content("renovate.json")).toContain(`presets--v${versionIn("presets/package.json")}`);
    expect(content("sonar-project.properties")).toContain("sonar.projectKey=example_project");
    expect(content("CLAUDE.md")).toContain("@node_modules/@koodauspaja/presets/shared-rules.md");
    expect(content("package-lock.json")).toBe('{ "lockfileVersion": 3 }\n');
    expect(content(".npmrc")).toBe(readFileSync(join(root, ".npmrc"), "utf8"));
    expect(content(".github/workflows/pull-request-text.yml")).toContain('branches: ["trunk"]');
    const node = Number(readFileSync(join(root, ".nvmrc"), "utf8").trim());
    expect(JSON.parse(content("renovate.json") as string).packageRules[0].allowedVersions).toBe(
      `<${node + 1}`
    );
    expect(content(".github/ISSUE_TEMPLATE/feature.md")).not.toMatch(/skill|preset/);
    expect(JSON.parse(content("package.json") as string).name).toBe("project");
    for (const entry of tree.tree) expect(entry.content, entry.path).not.toMatch(/\{\{\w+\}\}/);
    expect(deps.args[0]).toEqual(
      expect.arrayContaining(["--package-lock-only", "--ignore-scripts"])
    );
    expect(sent("git/commits")).toEqual({
      message: "chore: set up the way of working\n\nCloses #7",
      tree: "t2",
      parents: ["c1"],
    });
    expect(sent("git/refs")).toEqual({ ref: "refs/heads/chore/7-way-of-working", sha: "c2" });
    const created = calls.find((call) => call[0] === "issue" && call[1] === "create");
    expect(created).toEqual(expect.arrayContaining(["--label", "chore"]));
    expect(calls.find((call) => call[0] === "pr" && call[1] === "create")).toEqual(
      expect.arrayContaining(["--head", "chore/7-way-of-working"])
    );
  });

  it("writes JSON and TypeScript exactly as Biome would format them, so the project's lint passes", () => {
    const { sent } = run(fresh());
    const biome = join(root, "node_modules/.bin/biome");
    const tree = sent("git/trees -X POST").tree as { path: string; content: string }[];
    const formatted = tree.filter(
      (entry) => /\.(json|ts)$/.test(entry.path) && entry.path !== "package-lock.json"
    );
    expect(formatted.map((entry) => entry.path)).toContain("renovate.json");
    for (const { path, content } of formatted) {
      const printed = spawnSync(biome, ["format", `--stdin-file-path=${path}`], {
        cwd: root,
        input: content,
        encoding: "utf8",
      });
      expect(printed.stdout, path).toBe(content);
    }
  });

  it("writes only the files the repository lacks, leaving its own package.json and lockfile", () => {
    const { output, sent, deps } = run(fresh(ALL.filter((path) => path !== "CLAUDE.md")));
    expect(output.outs.at(-1)).toBe(
      `Files: opened https://github.com/${REPO}/pull/8, adding CLAUDE.md`
    );
    expect(sent("git/trees -X POST").tree.map((entry: { path: string }) => entry.path)).toEqual([
      "CLAUDE.md",
    ]);
    expect(deps.args).toEqual([]);
  });

  it("goes on under the open setup issue, and says so when its pull request is open", () => {
    const rules = [
      [["issue", "list"], ok(JSON.stringify([{ number: 3, title: "Set up the way of working" }]))],
      [["pr", "list"], ok(`https://github.com/${REPO}/pull/4\n`)],
      ...fresh(),
    ] as Rule[];
    const { output, calls } = run(rules);
    expect(output.outs).toEqual([
      `Files: https://github.com/${REPO}/pull/4 adds them already; merge it once its checks pass`,
    ]);
    const listed = calls.find((call) => call[0] === "pr" && call[1] === "list");
    expect(listed).toContain("chore/3-way-of-working");
    // A fork's pull request by the same branch name is not the setup's.
    expect(listed?.join(" ")).toContain("select(.isCrossRepository | not)");
    expect(calls.some((call) => call.includes("create"))).toBe(false);
  });

  it("opens the issue without an Issue Type where the repository has none", () => {
    const refused = failed("gh: Issue types are not available for this repository (HTTP 422)");
    const { output } = run([[["issues/7", "PATCH"], refused], ...fresh()]);
    expect(output.outs).toContain(
      "Issue Type: not set on #7, gh: Issue types are not available for this repository (HTTP 422)"
    );
  });

  it("stops, saying why, when npm cannot make the lockfile", () => {
    expect(() => run(fresh(), fakeNpm(failed("npm error E404")))).toThrow(
      "npm install failed: npm error E404"
    );
  });

  it("names the workflow scope when GitHub refuses the files as if the repository were not there", () => {
    const refused = failed("gh: Not Found (HTTP 404)");
    expect(() => run([[["git/trees", "-X POST"], refused], ...fresh()])).toThrow(WORKFLOW_SCOPE);
    const plain = fresh(ALL.filter((path) => path !== "CLAUDE.md"));
    expect(() => run([[["git/trees", "-X POST"], refused], ...plain])).toThrow(
      /^gh api .* failed: gh: Not Found \(HTTP 404\)$/
    );
  });

  it("moves a setup branch a stopped run left without a pull request", () => {
    const { calls } = run([[["git/ref/heads/chore/7-way-of-working"], ok("{}")], ...fresh()]);
    const moved = calls.find(
      (call) => call.includes("PATCH") && call.join(" ").includes("git/refs/heads")
    );
    expect(moved).toEqual(expect.arrayContaining(["sha=c2", "force=true"]));
    expect(calls.some((call) => call.join(" ").includes("git/refs -X POST"))).toBe(false);
  });

  it("refuses a repository with no commit, saying what to do", () => {
    const empty = failed("gh: Git Repository is empty. (HTTP 409)");
    expect(() => run([[["commits/HEAD"], empty], ...fresh()])).toThrow(
      "the repository has no commit yet; add one, such as a README, and run this again"
    );
    expect(() => run([[["commits/HEAD"], failed("gh: Bad credentials")], ...fresh()])).toThrow(
      "gh api failed: gh: Bad credentials"
    );
  });

  it("finds the setup issue by listing the open chore issues, not by search", () => {
    const { calls } = run(fresh());
    const listed = calls.find((call) => call[0] === "issue" && call[1] === "list");
    expect(listed).toEqual(expect.arrayContaining(["--label", "chore"]));
    expect(listed).not.toContain("--search");
  });

  it("stops when GitHub's CLI answers no issue's address", () => {
    expect(() => run([[["issue", "create"], ok("\n")], ...fresh()])).toThrow(
      "GitHub's CLI answered no issue's address"
    );
  });

  it("says so when the repository has every shared file", () => {
    const { output, calls } = run(fresh(ALL));
    expect(output.outs).toEqual(["Files: the shared files exist already"]);
    expect(calls.some((call) => call.includes("create"))).toBe(false);
  });
});
