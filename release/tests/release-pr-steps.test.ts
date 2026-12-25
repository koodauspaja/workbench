/**
 * Opening the release pull request from a real repository and its `origin`,
 * GitHub's CLI given by the test.
 *
 * decisions/027-release-tool.md
 */

import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ran } from "../../shared/process.ts";
import { type Deps, defaultDeps, runCommand, startCommand, USAGE } from "../release-pr-steps.ts";
import { makeRepo, manifest, type Repo, recorder } from "./repo.ts";

/**
 * The test repository's settings: one part, `app`.
 *
 * decisions/027-release-tool.md
 */
const SETTINGS = JSON.stringify({ repository: "example/project", parts: [{ folder: "app" }] });

let repo: Repo;
let ghCalls: { args: readonly string[]; input: string | undefined }[];

beforeEach(() => {
  repo = makeRepo();
  ghCalls = [];
  repo.commit("feat: start the app (#1)", {
    "release-parts.json": SETTINGS,
    "app/package.json": manifest("@example/app", "0.0.0"),
  });
  repo.run("push", "--quiet", "origin", "main");
});

afterEach(() => {
  repo.remove();
  vi.restoreAllMocks();
});

/**
 * Dependencies on the test repository, GitHub's CLI answering `gh`.
 *
 * decisions/027-release-tool.md
 */
function deps(
  gh: Ran = { ok: true, stdout: "https://github.com/example/project/pull/9\n", stderr: "" }
): Deps {
  return {
    git: repo.git,
    today: () => "2026-12-25",
    gh: (args, input) => {
      ghCalls.push({ args, input });
      return gh;
    },
    removeFile: (path) => rmSync(join(repo.dir, path), { force: true }),
  };
}

/**
 * Runs the command with `args`.
 *
 * decisions/027-release-tool.md
 */
function run(args: string[], given = deps()) {
  const output = recorder();
  return { code: runCommand(["node", "release-pr", ...args], given, output), output };
}

/**
 * A file's text on a branch of `origin`, its last newline trimmed.
 *
 * decisions/027-release-tool.md
 */
const onOrigin = (branch: string, path: string) => {
  repo.run("fetch", "--quiet", "origin", branch);
  return repo.run("show", `origin/${branch}:${path}`);
};

/**
 * Releases `version` of `app` by hand: its manifest, a tag, pushed.
 *
 * decisions/027-release-tool.md
 */
function released(version: string, subject: string) {
  repo.commit(subject, { "app/package.json": manifest("@example/app", version) });
  repo.run("tag", `app--v${version}`);
  repo.run("push", "--quiet", "--tags", "origin", "main");
}

describe("runCommand", () => {
  it.each([[["--json"]], [["origin/main"]], [["--bogus"]]])("prints its usage for %j", (args) => {
    const { code, output } = run(args);
    expect([code, output.errs]).toEqual([1, [USAGE]]);
  });

  it("opens the release pull request, leaving the working tree as it was", () => {
    const head = repo.run("rev-parse", "HEAD");
    const { code, output } = run([]);
    expect(code).toBe(0);
    expect(output.outs.at(-1)).toBe("Opened https://github.com/example/project/pull/9");
    expect(JSON.parse(onOrigin("release/app-0.1.0", "app/package.json")).version).toBe("0.1.0");
    expect(onOrigin("release/app-0.1.0", "app/CHANGELOG.md")).toBe(
      "# Changelog\n\nThe releases of `@example/app`, newest first.\n\n## 0.1.0 (2026-12-25)\n\n### Features\n\n- Start the app ([#1](https://github.com/example/project/pull/1))"
    );
    expect(repo.run("log", "-1", "--format=%s", "origin/release/app-0.1.0")).toBe(
      "chore: release app 0.1.0"
    );
    expect(ghCalls[0]?.args).toEqual([
      "pr",
      "create",
      "--repo",
      "example/project",
      "--base",
      "main",
      "--head",
      "release/app-0.1.0",
      "--title",
      "chore: release app 0.1.0",
      "--body-file",
      "-",
    ]);
    expect(ghCalls[0]?.input).toContain("## @example/app (first release) → 0.1.0");
    expect([repo.run("rev-parse", "HEAD"), repo.run("status", "--porcelain")]).toEqual([head, ""]);
    expect(existsSync(join(repo.dir, ".git/koodauspaja-release.index"))).toBe(false);
  });

  it("writes the entries of the releases before it when the part has no changelog yet", () => {
    repo.run("tag", "app--v0.1.0");
    released("0.1.1", "fix: mend the app (#2)");
    repo.commit("feat: grow the app (#3)", { "app/index.js": "3" });
    repo.run("push", "--quiet", "origin", "main");
    expect(run([]).code).toBe(0);
    expect(onOrigin("release/app-0.2.0", "app/CHANGELOG.md")).toBe(
      [
        "# Changelog",
        "",
        "The releases of `@example/app`, newest first.",
        "",
        "## 0.2.0 (2026-12-25)",
        "",
        "### Features",
        "",
        "- Grow the app ([#3](https://github.com/example/project/pull/3))",
        "",
        "## 0.1.1 (2026-12-20)",
        "",
        "### Fixes",
        "",
        "- Mend the app ([#2](https://github.com/example/project/pull/2))",
        "",
        "## 0.1.0 (2026-12-20)",
        "",
        "### Features",
        "",
        "- Start the app ([#1](https://github.com/example/project/pull/1))",
      ].join("\n")
    );
  });

  it("adds to the changelog the part has", () => {
    repo.commit("chore: release app 0.1.0", {
      "app/package.json": manifest("@example/app", "0.1.0"),
      "app/CHANGELOG.md": "# Changelog\n\n## 0.1.0 (2026-12-20)\n\nFirst.\n",
    });
    repo.run("tag", "app--v0.1.0");
    repo.commit("chore: tidy the app (#4)", { "app/index.js": "4" });
    repo.run("push", "--quiet", "--tags", "origin", "main");
    expect(run([]).code).toBe(0);
    expect(onOrigin("release/app-0.1.1", "app/CHANGELOG.md")).toBe(
      "# Changelog\n\n## 0.1.1 (2026-12-25)\n\n### Other changes\n\n- Tidy the app ([#4](https://github.com/example/project/pull/4))\n\n## 0.1.0 (2026-12-20)\n\nFirst."
    );
  });

  it("opens a pre-release", () => {
    expect(run(["--pre", "rc"]).code).toBe(0);
    expect(JSON.parse(onOrigin("release/app-0.1.0-rc.1", "app/package.json")).version).toBe(
      "0.1.0-rc.1"
    );
  });

  it("shows what it would do, and does nothing, on a dry run", () => {
    const { code, output } = run(["--dry-run"]);
    expect(code).toBe(0);
    expect(output.outs.slice(-3)).toEqual([
      "Would open release/app-0.1.0: chore: release app 0.1.0",
      "Would write app/package.json",
      "Would write app/CHANGELOG.md",
    ]);
    expect(repo.run("ls-remote", "--heads", "origin")).not.toContain("release/");
    expect(ghCalls).toEqual([]);
  });

  it("has nothing to release without a commit since the latest release", () => {
    released("0.1.0", "chore: release app 0.1.0");
    const { code, output } = run([]);
    expect([code, output.outs.at(-1)]).toEqual([0, "Nothing to release."]);
  });

  it("refuses while a version in a manifest is not yet released", () => {
    repo.commit("chore: release app 0.1.0", {
      "app/package.json": manifest("@example/app", "0.1.0"),
    });
    repo.run("push", "--quiet", "origin", "main");
    const { code, output } = run([]);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "Not released yet: @example/app 0.1.0. Let its release finish, or rerun it, before opening the next.",
    ]);
  });

  it("plans from origin's branch, not from the local one", () => {
    repo.commit("feat: not pushed (#5)", { "app/local.js": "l" });
    run(["--dry-run"]);
    const { output } = run(["--dry-run"]);
    expect(output.outs.join("\n")).not.toContain("Not pushed");
  });

  it("says the branch is pushed when its pull request could not be opened", () => {
    const { code, output } = run([], deps({ ok: false, stdout: "", stderr: "not signed in\n" }));
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "release/app-0.1.0 is pushed, but its pull request could not be opened: not signed in",
    ]);
  });

  it("says why it could not open the release", () => {
    repo.run("remote", "remove", "origin");
    const { code, output } = run([]);
    expect(code).toBe(1);
    expect(output.errs[0]).toMatch(/^Could not open the release: git fetch failed:/);
  });
});

describe("the defaults", () => {
  it("removes a file, there or not", () => {
    const path = join(repo.dir, "app/package.json");
    defaultDeps.removeFile(path);
    defaultDeps.removeFile(path);
    expect(existsSync(path)).toBe(false);
  });

  it("runs on this process's arguments", async () => {
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "release-pr", "--bogus"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});
