/**
 * Writes the files every new project shares that its default branch lacks, as
 * its first pull request, under an issue of its own; a file it has is never
 * touched. GitHub's CLI, npm and the plugin's folder are passed in.
 *
 * decisions/074-new-project-files.md
 */

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Output } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { runNpm } from "../shared/programs.ts";
import { type Gh, ghText, printable } from "./github.ts";
import {
  COPIED,
  issueBody,
  missingFiles,
  packageJson,
  render,
  SETUP_TITLE,
  TEMPLATED,
  type Workbench,
} from "./new-project-files-plan.ts";

/**
 * What the step runs through besides GitHub's CLI: npm, for the lockfile, and
 * the plugin's folder, which is workbench's repository at a release.
 *
 * decisions/074-new-project-files.md
 */
export interface FilesDeps {
  /** Runs npm in a folder. */
  npm: (args: readonly string[], cwd: string) => Ran;
  root: string;
}

/**
 * The real npm, and the folder this file's plugin is installed in.
 *
 * decisions/074-new-project-files.md
 */
export const defaultFilesDeps: FilesDeps = {
  npm: runNpm,
  root: resolve(import.meta.dirname, ".."),
};

/**
 * Where the shared CI is released from.
 *
 * decisions/074-new-project-files.md
 */
const WORKBENCH = "koodauspaja/workbench";

/**
 * What a token needs to write a workflow file, and how to give it that.
 *
 * decisions/074-new-project-files.md
 */
export const WORKFLOW_SCOPE =
  "writing the workflow files needs gh's workflow scope: run gh auth refresh -s workflow, then run this again";

/**
 * Where the plugin keeps the templates, in the new-project skill's folder.
 *
 * decisions/074-new-project-files.md
 */
const TEMPLATES = "plugin/skills/new-project/templates";

/**
 * Opens the pull request that adds the shared files `repo` lacks, under the
 * setup issue; says so when it has them all, or when the pull request is open.
 *
 * decisions/074-new-project-files.md
 */
export function files(gh: Gh, output: Output, repo: string, deps: FilesDeps): void {
  const read = gh(["api", `repos/${repo}/commits/HEAD`, "--jq", '.sha + " " + .commit.tree.sha']);
  // A repository made empty in the browser has no default branch to branch from.
  if (!read.ok && read.stderr.includes("Git Repository is empty")) {
    throw new Error(
      "the repository has no commit yet; add one, such as a README, and run this again"
    );
  }
  if (!read.ok) throw new Error(`gh api failed: ${read.stderr.trim()}`);
  const [commit, tree] = read.stdout.trim().split(" ") as [string, string];
  // As JSON, so a path with a line break in it reads as one path.
  const listed = ghText(gh, [
    "api",
    `repos/${repo}/git/trees/${tree}?recursive=1`,
    "--jq",
    "[.tree[].path]",
  ]);
  const missing = missingFiles(JSON.parse(listed) as string[]);
  if (missing.length === 0) {
    output.out("Files: the shared files exist already");
    return;
  }
  const issue = setupIssue(gh, output, repo, missing);
  const branch = `chore/${issue}-way-of-working`;
  const list = ["pr", "list", "--repo", repo, "--head", branch, "--state", "open"];
  // Only one from the repository itself: a fork's could take the same branch name.
  const own = '[.[] | select(.isCrossRepository | not)][0].url // ""';
  const open = ghText(gh, [...list, "--json", "url,isCrossRepository", "--jq", own]).trim();
  if (open !== "") {
    output.out(`Files: ${open} adds them already; merge it once its checks pass`);
    return;
  }
  const entries = contents(gh, repo, missing, deps).map(([path, content]) => ({
    path,
    mode: "100644",
    type: "blob",
    content,
  }));
  const post = (path: string, body: unknown) =>
    JSON.parse(
      ghText(
        gh,
        ["api", `repos/${repo}/${path}`, "-X", "POST", "--input", "-"],
        JSON.stringify(body)
      )
    ) as { sha: string };
  let made: { sha: string };
  try {
    made = post("git/trees", { base_tree: tree, tree: entries });
  } catch (error) {
    // GitHub answers a token without the workflow scope as if the repository were not there.
    const workflows = missing.some((path) => path.startsWith(".github/workflows/"));
    if (!workflows || !(error as Error).message.includes("Not Found")) throw error;
    throw new Error(`${WORKFLOW_SCOPE}; ${(error as Error).message}`);
  }
  const message = `chore: set up the way of working\n\nCloses #${issue}`;
  const added = post("git/commits", { message, tree: made.sha, parents: [commit] });
  // A branch a stopped run left, with no pull request, is the wizard's own to move.
  const left = gh(["api", `repos/${repo}/git/ref/heads/${branch}`]).ok;
  if (left) {
    const path = `repos/${repo}/git/refs/heads/${branch}`;
    ghText(gh, ["api", path, "-X", "PATCH", "-f", `sha=${added.sha}`, "-F", "force=true"]);
  } else {
    post("git/refs", { ref: `refs/heads/${branch}`, sha: added.sha });
  }
  const title = "chore: set up the way of working";
  const body = `Closes #${issue}\n\nThe shared files the repository did not have, written by the new-project wizard.\n`;
  const url = ghText(gh, [
    "pr",
    "create",
    "--repo",
    repo,
    "--head",
    branch,
    "--title",
    title,
    "--body",
    body,
  ]).trim();
  output.out(`Files: opened ${url}, adding ${missing.join(", ")}`);
}

/**
 * The open setup issue's number, opening it with the `chore` label, and the
 * Task type where the repository has types, when there is none.
 *
 * decisions/074-new-project-files.md
 */
function setupIssue(gh: Gh, output: Output, repo: string, missing: string[]): number {
  // Listed, not searched: GitHub's search lags behind an issue opened moments ago.
  const search = [
    "issue",
    "list",
    "--repo",
    repo,
    "--state",
    "open",
    "--label",
    "chore",
    "--limit",
    "200",
  ];
  const found = JSON.parse(ghText(gh, [...search, "--json", "number,title"])) as {
    number: number;
    title: string;
  }[];
  const same = found.find((issue) => issue.title === SETUP_TITLE);
  if (same !== undefined) return same.number;
  const create = ["issue", "create", "--repo", repo, "--title", SETUP_TITLE, "--label", "chore"];
  const url = ghText(gh, [...create, "--body", issueBody(missing)]).trim();
  const number = Number(/\/issues\/(\d+)$/.exec(url)?.[1] ?? Number.NaN);
  if (Number.isNaN(number)) throw new Error("GitHub's CLI answered no issue's address");
  output.out(`Files: opened ${url}`);
  // A repository outside an organisation has no Issue Types; the issue stands without one.
  const typed = gh(["api", `repos/${repo}/issues/${number}`, "-X", "PATCH", "-f", "type=Task"]);
  if (!typed.ok) output.out(`Issue Type: not set on #${number}, ${printable(typed.stderr.trim())}`);
  return number;
}

/**
 * Each missing file's path and text: copied, filled in, or made, the lockfile
 * by npm from the `package.json` beside it.
 *
 * decisions/074-new-project-files.md
 */
function contents(gh: Gh, repo: string, missing: string[], deps: FilesDeps): [string, string][] {
  const read = (path: string) => readFileSync(join(deps.root, path), "utf8");
  const version = (path: string) => (JSON.parse(read(path)) as { version: string }).version;
  const [owner, name] = repo.split("/") as [string, string];
  const ci = version("ci/ci.json");
  const ciCommit = ghText(gh, [
    "api",
    `repos/${WORKBENCH}/commits/ci--v${ci}`,
    "--jq",
    ".sha",
  ]).trim();
  const node = Number(read(".nvmrc").trim());
  const branch = ghText(gh, ["api", `repos/${repo}`, "--jq", ".default_branch"]).trim();
  const values = {
    owner,
    name,
    branch,
    ci,
    ciCommit,
    presets: version("presets/package.json"),
    nodeNext: String(node + 1),
  };
  const manifest = packageJson(name, JSON.parse(read("package.json")) as Workbench, {
    presets: values.presets,
    checks: version("checks/package.json"),
  });
  return missing.map((path): [string, string] => {
    if ((COPIED as readonly string[]).includes(path)) return [path, read(path)];
    if ((TEMPLATED as readonly string[]).includes(path)) {
      return [path, render(read(`${TEMPLATES}/${path}.tmpl`), values)];
    }
    if (path === "package.json") return [path, manifest];
    return [path, lockfile(manifest, deps)];
  });
}

/**
 * The lockfile npm makes for `manifest`, in a folder of its own, running no
 * package's install script.
 *
 * decisions/074-new-project-files.md
 */
function lockfile(manifest: string, deps: FilesDeps): string {
  const folder = mkdtempSync(join(tmpdir(), "new-project-"));
  try {
    writeFileSync(join(folder, "package.json"), manifest);
    const args = ["install", "--package-lock-only", "--ignore-scripts", "--no-audit", "--no-fund"];
    // In the folder itself: with --prefix from elsewhere, npm records the folder as a dependency.
    const ran = deps.npm(args, folder);
    if (!ran.ok) throw new Error(`npm install failed: ${ran.stderr.trim()}`);
    return readFileSync(join(folder, "package-lock.json"), "utf8");
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
