/**
 * Opening the release pull request from a real repository and its `origin`,
 * GitHub's CLI given by the test.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { existsSync, readdirSync, rmSync } from "node:fs";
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
let ghAnswers: Record<string, Ran>;

beforeEach(() => {
  repo = makeRepo();
  ghCalls = [];
  ghAnswers = {};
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
 * A command's success with `stdout`.
 *
 * decisions/027-release-tool.md
 */
const ok = (stdout: string): Ran => ({ ok: true, stdout, stderr: "" });

/**
 * Dependencies on the test repository. GitHub's CLI answers from `ghAnswers`
 * by its first two arguments, and by default as for no open pull request, an
 * existing GitHub release, and a pull request opened.
 *
 * decisions/027-release-tool.md
 */
function deps(): Deps {
  const defaults: Record<string, Ran> = {
    "pr list": ok("[]"),
    "release view": ok("{}"),
  };
  return {
    git: repo.git,
    today: () => "2026-12-25",
    gh: (args, input) => {
      ghCalls.push({ args, input });
      const key = args.slice(0, 2).join(" ");
      return ghAnswers[key] ?? defaults[key] ?? ok("https://github.com/example/project/pull/9\n");
    },
    removeFile: (path) => rmSync(path, { force: true }),
  };
}

/**
 * The CLI's call that opened or rebuilt the pull request.
 *
 * decisions/027-release-tool.md
 */
const written = () => ghCalls.find((call) => call.args[1] === "create" || call.args[1] === "edit");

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
    expect(JSON.parse(onOrigin("release/main", "app/package.json")).version).toBe("0.1.0");
    expect(onOrigin("release/main", "app/CHANGELOG.md")).toBe(
      "# Changelog\n\nThe releases of `@example/app`, newest first.\n\n## 0.1.0 (2026-12-25)\n\n### Features\n\n- Start the app ([#1](https://github.com/example/project/pull/1))"
    );
    expect(repo.run("log", "-1", "--format=%s", "origin/release/main")).toBe(
      "chore: release app 0.1.0"
    );
    expect(written()?.args).toEqual([
      "pr",
      "create",
      "--repo",
      "example/project",
      "--base",
      "main",
      "--head",
      "release/main",
      "--title",
      "chore: release app 0.1.0",
      "--body-file",
      "-",
    ]);
    expect(written()?.input).toContain("## @example/app (first release) → 0.1.0");
    expect([repo.run("rev-parse", "HEAD"), repo.run("status", "--porcelain")]).toEqual([head, ""]);
    expect(readdirSync(join(repo.dir, ".git")).filter((name) => name.includes("release"))).toEqual(
      []
    );
  });

  it("lists a release's pre-releases in its entry when it writes the entries before it", () => {
    repo.run("tag", "app--v0.1.0");
    released("0.2.0-rc.1", "feat: try (#2)");
    released("0.2.0", "fix: settle (#3)");
    repo.commit("fix: mend (#4)", { "app/index.js": "4" });
    repo.run("push", "--quiet", "origin", "main");
    expect(run([]).code).toBe(0);
    const entry = onOrigin("release/main", "app/CHANGELOG.md")
      .split("## 0.2.0 (")[1]
      ?.split("\n## ")[0];
    expect(entry).toContain("- Try ([#2]");
  });

  it("writes the entries of the releases before it when the part has no changelog yet", () => {
    repo.run("tag", "app--v0.1.0");
    released("0.1.1", "fix: mend the app (#2)");
    repo.commit("feat: grow the app (#3)", { "app/index.js": "3" });
    repo.run("push", "--quiet", "origin", "main");
    expect(run([]).code).toBe(0);
    expect(onOrigin("release/main", "app/CHANGELOG.md")).toBe(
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
    expect(onOrigin("release/main", "app/CHANGELOG.md")).toBe(
      "# Changelog\n\n## 0.1.1 (2026-12-25)\n\n### Other changes\n\n- Tidy the app ([#4](https://github.com/example/project/pull/4))\n\n## 0.1.0 (2026-12-20)\n\nFirst."
    );
  });

  it("opens a pre-release", () => {
    expect(run(["--pre", "rc"]).code).toBe(0);
    expect(JSON.parse(onOrigin("release/main", "app/package.json")).version).toBe("0.1.0-rc.1");
  });

  it("shows what it would do, and does nothing, on a dry run", () => {
    const { code, output } = run(["--dry-run"]);
    expect(code).toBe(0);
    expect(output.outs.slice(-3)).toEqual([
      "Would open release/main into main: chore: release app 0.1.0",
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
    ghAnswers["pr create"] = { ok: false, stdout: "", stderr: "not signed in\n" };
    const { code, output } = run([]);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "release/main is pushed, but its pull request could not be opened: not signed in",
    ]);
  });

  it("rebuilds the open release pull request from the branch as it is now", () => {
    expect(run([]).code).toBe(0);
    repo.commit("fix: mend the app (#6)", { "app/index.js": "6" });
    repo.run("push", "--quiet", "origin", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    ghCalls = [];
    const { code, output } = run([]);
    expect([code, output.outs.at(-1)]).toEqual([
      0,
      "Rebuilt https://github.com/example/project/pull/9",
    ]);
    expect(written()?.args.slice(0, 5)).toEqual([
      "pr",
      "edit",
      "https://github.com/example/project/pull/9",
      "--repo",
      "example/project",
    ]);
    expect(onOrigin("release/main", "app/CHANGELOG.md")).toContain("Mend the app");
  });

  it("refuses while a tagged version has no GitHub release yet", () => {
    released("0.1.0", "chore: release app 0.1.0");
    repo.commit("fix: mend (#7)", { "app/index.js": "7" });
    repo.run("push", "--quiet", "origin", "main");
    ghAnswers["release view"] = { ok: false, stdout: "", stderr: "release not found" };
    const { code, output } = run([]);
    expect(code).toBe(1);
    expect(output.errs[0]).toMatch(/^Not released yet: @example\/app 0.1.0\./);
  });

  it("refuses to rebuild over changes made by hand, unless forced", () => {
    expect(run([]).code).toBe(0);
    repo.run("fetch", "--quiet", "origin", "release/main");
    repo.run("switch", "--quiet", "-c", "release", "origin/release/main");
    repo.commit("docs: reword the entry", { "app/CHANGELOG.md": "Reworded" });
    repo.run("push", "--quiet", "origin", "release:release/main");
    repo.run("switch", "--quiet", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    const refused = run([]);
    expect([refused.code, refused.output.errs]).toEqual([
      1,
      [
        "release/main holds changes made by hand, which a rebuild drops. Run again with --force, then make them again.",
      ],
    ]);
    expect(onOrigin("release/main", "app/CHANGELOG.md")).toBe("Reworded");
    expect(run(["--force"]).code).toBe(0);
    expect(onOrigin("release/main", "app/CHANGELOG.md")).toContain("Start the app");
  });

  it("rebuilds a release updated from its branch, which is no change by hand", () => {
    expect(run([]).code).toBe(0);
    repo.commit("fix: mend (#6)", { "app/index.js": "6" });
    repo.run("push", "--quiet", "origin", "main");
    repo.run("fetch", "--quiet", "origin", "release/main");
    repo.run("switch", "--quiet", "-c", "release", "origin/release/main");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge branch 'main' into release/main", "main");
    repo.run("push", "--quiet", "origin", "release:release/main");
    repo.run("switch", "--quiet", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    expect(run([]).output.outs.at(-1)).toBe("Rebuilt https://github.com/example/project/pull/9");
  });

  it("refuses to rebuild over a changelog edited into the tool's own commit", () => {
    expect(run([]).code).toBe(0);
    repo.run("fetch", "--quiet", "origin", "release/main");
    repo.run("switch", "--quiet", "-c", "release", "origin/release/main");
    repo.commit("unused", { "app/CHANGELOG.md": "Reworded" });
    repo.run("reset", "--quiet", "--soft", "HEAD~2");
    repo.run("commit", "--quiet", "-C", "origin/release/main");
    repo.run("push", "--quiet", "--force", "origin", "release:release/main");
    repo.run("switch", "--quiet", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    expect(run([]).output.errs[0]).toMatch(/^release\/main holds changes made by hand/);
  });

  it("rebuilds over a changelog main changed meanwhile only when forced", () => {
    const old = "# Changelog\n\n## 0.1.0 (2026-12-20)\n\n### Features\n\n- Start\n\n- Typo\n";
    repo.commit("chore: release app 0.1.0 (#2)", {
      "app/package.json": manifest("@example/app", "0.1.0"),
      "app/CHANGELOG.md": old,
    });
    repo.run("tag", "app--v0.1.0");
    repo.commit("fix: mend (#6)", { "app/index.js": "6" });
    repo.run("push", "--quiet", "--tags", "origin", "main");
    expect(run([]).code).toBe(0);
    repo.commit("docs: fix a typo (#7)", { "app/CHANGELOG.md": old.replace("Typo", "Fixed") });
    repo.run("push", "--quiet", "origin", "main");
    repo.run("fetch", "--quiet", "origin", "release/main");
    repo.run("switch", "--quiet", "-c", "release", "origin/release/main");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge branch 'main' into release/main", "main");
    repo.run("push", "--quiet", "origin", "release:release/main");
    repo.run("switch", "--quiet", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    expect(run([]).output.errs[0]).toMatch(/^release\/main holds changes made by hand/);
    expect(run(["--force"]).output.outs.at(-1)).toBe(
      "Rebuilt https://github.com/example/project/pull/9"
    );
  });

  it("counts a release whose written tree this clone lacks as changed by hand", () => {
    const base = repo.run("rev-parse", "HEAD");
    repo.run("switch", "--quiet", "-c", "release");
    repo.commit(`chore: release app 0.1.0\n\nKoodauspaja-Release: ${base} ${"0".repeat(40)}`, {
      "app/package.json": manifest("@example/app", "0.1.0"),
    });
    repo.run("push", "--quiet", "origin", "release:release/main");
    repo.run("switch", "--quiet", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    expect(run([]).output.errs[0]).toMatch(/^release\/main holds changes made by hand/);
  });

  it("counts a release branch the tool made no commit on as changed by hand", () => {
    repo.run("push", "--quiet", "origin", "main:release/main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    expect(run([]).output.errs[0]).toMatch(/^release\/main holds changes made by hand/);
  });

  it("opens the release from a folder inside the repository", () => {
    const inApp = {
      ...deps(),
      git: (args: readonly string[], input?: string, env?: Record<string, string>) =>
        repo.git(["-C", "app", ...args], input, env),
    };
    expect(run([], inApp).code).toBe(0);
    expect(existsSync(join(repo.dir, ".git/koodauspaja-release.index"))).toBe(false);
  });

  it("never pushes over a change made while it rebuilt", () => {
    expect(run([]).code).toBe(0);
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    const racing = deps();
    const git = racing.git;
    racing.git = (args, input, env) => {
      if (args[0] === "push") repo.run("push", "--quiet", "--force", "origin", "main:release/main");
      return git(args, input, env);
    };
    const { code, output } = run([], racing);
    expect(code).toBe(1);
    expect(output.errs[0]).toMatch(/^Could not open the release: git push failed:/);
  });

  it("says why it could not list the open pull requests", () => {
    ghAnswers["pr list"] = { ok: false, stdout: "", stderr: "offline" };
    expect(run([]).output.errs).toEqual([
      "Could not open the release: GitHub could not list the pull requests of release/main: offline",
    ]);
  });

  it("fetches the branch whatever the clone's fetch settings", () => {
    repo.run("config", "remote.origin.fetch", "+refs/heads/other:refs/remotes/origin/other");
    repo.commit("feat: pushed (#8)", { "app/pushed.js": "p" });
    repo.run("push", "--quiet", "origin", "main");
    repo.run("update-ref", "refs/remotes/origin/main", "HEAD~1");
    expect(run(["--dry-run"]).output.outs.join("\n")).toContain("Pushed (#8)");
  });

  it("says why it could not open the release", () => {
    repo.run("remote", "remove", "origin");
    const { code, output } = run([]);
    expect(code).toBe(1);
    expect(output.errs[0]).toMatch(/^Could not open the release: git fetch failed:/);
  });
});

describe("--check", () => {
  /**
   * Opens the release with `args`, then checks out its branch as CI would.
   *
   * decisions/027-release-tool.md
   */
  function onRelease(args: string[] = []) {
    expect(run(args).code).toBe(0);
    repo.run("fetch", "--quiet", "origin", "release/main");
    repo.run("switch", "--quiet", "-c", "release", "origin/release/main");
  }

  /**
   * A commit on origin's main, the release branch left checked out.
   *
   * decisions/027-release-tool.md
   */
  function merged(subject: string, files: Record<string, string>) {
    repo.run("switch", "--quiet", "main");
    repo.commit(subject, files);
    repo.run("push", "--quiet", "origin", "main");
    repo.run("switch", "--quiet", "release");
  }

  it("passes a release as it was opened, a pre-release too", () => {
    onRelease();
    expect(run(["--check"]).output.outs).toEqual(["The release matches origin/main."]);
    repo.run("switch", "--quiet", "main");
    repo.run("branch", "--quiet", "-D", "release");
    onRelease(["--pre", "rc"]);
    expect(run(["--check"]).code).toBe(0);
  });

  it("fails a release missing a pull request merged since it was opened", () => {
    onRelease();
    merged("fix: mend the app (#6)", { "app/index.js": "6" });
    const { code, output } = run(["--check"]);
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "@example/app 0.1.0: its changelog entry lacks #6",
      "app: changed on origin/main since the release was opened",
      "Run koodauspaja-release-pr again to rebuild the release from the branch as it is now.",
    ]);
  });

  it("passes a pre-release beside a part that still carries an older one", () => {
    const parts = [{ folder: "app" }, { folder: "lib" }];
    repo.commit("chore: add lib", {
      "release-parts.json": JSON.stringify({ repository: "example/project", parts }),
      "lib/package.json": manifest("lib", "0.1.0-beta.1"),
    });
    repo.run("tag", "lib--v0.1.0-beta.1");
    repo.run("push", "--quiet", "--tags", "origin", "main");
    onRelease(["--pre", "rc"]);
    expect(run(["--check"]).output.outs).toEqual(["The release matches origin/main."]);
  });

  it("fails a release when its part changed by a commit naming no pull request", () => {
    onRelease();
    merged("fix: mend the app", { "app/index.js": "6" });
    expect(run(["--check"]).output.errs).toEqual([
      "app: changed on origin/main since the release was opened",
      "Run koodauspaja-release-pr again to rebuild the release from the branch as it is now.",
    ]);
  });

  it("fails a release that adds a manifest, or changes a part's changelog it does not release", () => {
    const parts = [{ folder: "app" }, { folder: "lib" }, { folder: "docs" }];
    repo.commit("chore: add lib", {
      "release-parts.json": JSON.stringify({ repository: "example/project", parts }),
    });
    repo.run("push", "--quiet", "origin", "main");
    onRelease();
    repo.commit("chore: slip in", {
      "lib/package.json": manifest("lib", "0.1.0"),
      "lib/CHANGELOG.md": "# Changelog\n",
    });
    expect(run(["--check"]).output.errs).toEqual(
      expect.arrayContaining([
        "It changes lib/CHANGELOG.md: not a manifest, nor a changelog it releases",
        "lib/package.json: a release adds none",
      ])
    );
  });

  it("fails a release that changes a manifest beyond its version", () => {
    onRelease();
    repo.commit("chore: describe it", {
      "app/package.json": `${JSON.stringify({ name: "@example/app", version: "0.1.0", description: "d" }, null, 2)}\n`,
    });
    expect(run(["--check"]).output.errs[0]).toBe(
      "app/package.json: a release changes only its version"
    );
  });

  it("never takes an earlier release's commit on the branch merged into for its own", () => {
    expect(run([]).code).toBe(0);
    repo.run("fetch", "--quiet", "origin", "release/main");
    repo.run("merge", "--quiet", "--ff-only", "origin/release/main");
    repo.run("tag", "app--v0.1.0");
    repo.run("push", "--quiet", "--tags", "origin", "main");
    expect(run(["--check"]).output.errs).toContain(
      "It holds no commit koodauspaja-release-pr made"
    );
  });

  it("fails a branch the tool made no release commit on", () => {
    expect(run(["--check"]).output.errs).toContain(
      "It holds no commit koodauspaja-release-pr made"
    );
  });

  it("fails a release that changes any file but a manifest or a changelog", () => {
    onRelease();
    repo.commit("fix: slip in code", { "app/index.js": "x" });
    expect(run(["--check"]).output.errs).toEqual([
      "It changes app/index.js: not a manifest, nor a changelog it releases",
      "Run koodauspaja-release-pr again to rebuild the release from the branch as it is now.",
    ]);
  });

  it("fails a release whose manifest is gone", () => {
    onRelease();
    repo.run("rm", "--quiet", "app/package.json");
    repo.run("commit", "--quiet", "-m", "chore: drop it");
    expect(run(["--check"]).output.errs[0]).toBe(
      "@example/app: no version where its commits give 0.1.0"
    );
  });

  it("refuses a release mixing pre-releases", () => {
    const parts = [{ folder: "app" }, { folder: "lib" }];
    repo.commit("chore: add lib", {
      "release-parts.json": JSON.stringify({ repository: "example/project", parts }),
      "lib/package.json": manifest("lib", "0.0.0"),
    });
    repo.run("push", "--quiet", "origin", "main");
    repo.commit("chore: release", {
      "app/package.json": manifest("@example/app", "0.1.0-rc.1"),
      "lib/package.json": manifest("lib", "0.1.0-beta.1"),
    });
    expect(run(["--check"]).output.errs).toEqual([
      "Could not open the release: the release mixes pre-releases rc, beta",
    ]);
  });

  it.each([[["--check", "--dry-run"]], [["--check", "--force"]], [["--check", "--pre", "rc"]]])(
    "prints its usage for %j",
    (args) => {
      expect(run(args).output.errs).toEqual([USAGE]);
    }
  );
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

describe("a promoted release", () => {
  /**
   * The app's settings: the whole repository, its version in its `v` tags,
   * releases promoted into `release`, with `more` beside them.
   *
   * decisions/052-release-apps.md
   */
  function promoted(more: Record<string, unknown> = {}) {
    repo.run("push", "--quiet", "origin", "main:release");
    repo.commit("feat: the app (#2)", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        promoteTo: "release",
        parts: [{ folder: ".", versionFrom: "tags", tagPrefix: "v" }],
        ...more,
      }),
      "package.json": JSON.stringify({ name: "app", private: true }),
    });
    repo.run("push", "--quiet", "origin", "main");
  }

  /**
   * A GraphQL answer: an issue with `labels`, or a pull request closing issues
   * with theirs.
   *
   * decisions/052-release-apps.md
   */
  const labelled = (found: unknown) =>
    ok(JSON.stringify({ data: { repository: { issueOrPullRequest: found } } }));
  const labels = (...names: string[]) => ({ labels: { nodes: names.map((name) => ({ name })) } });

  it("opens the pull request from main into the release branch, committing nothing", () => {
    promoted();
    const { code, output } = run([]);
    expect([code, output.outs.at(-1)]).toEqual([
      0,
      "Opened https://github.com/example/project/pull/9",
    ]);
    expect(written()?.args.slice(0, 8)).toEqual([
      "pr",
      "create",
      "--repo",
      "example/project",
      "--base",
      "release",
      "--head",
      "main",
    ]);
    expect(written()?.input).toContain("## app (first release) → 0.1.0");
    expect(repo.run("ls-remote", "--heads", "origin", "release/main")).toBe("");
  });

  it("plans from the tag on the release branch's merge, which main never holds", () => {
    promoted();
    repo.run("fetch", "--quiet", "origin", "release");
    repo.run("switch", "--quiet", "-c", "promoting", "origin/release");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge main into release", "main");
    repo.run("tag", "v0.1.0");
    repo.run("push", "--quiet", "--tags", "origin", "promoting:release");
    repo.run("switch", "--quiet", "main");
    repo.commit("feat: more (#3)", { "src/a.ts": "a" });
    repo.run("push", "--quiet", "origin", "main");
    expect(run(["--dry-run"]).output.outs.slice(0, 3)).toEqual([
      "app: 0.1.0 -> 0.2.0",
      "  1 feature(s); minor from 0.1.0",
      "  feature: More (#3)",
    ]);
  });

  it("lists a commit on the release branch no tag covers, and checks from the merge", () => {
    promoted();
    repo.run("fetch", "--quiet", "origin", "release");
    repo.run("switch", "--quiet", "-c", "promoting", "origin/release");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge main into release", "main");
    repo.run("tag", "v0.1.0");
    repo.commit("fix: a hotfix whose release never ran (#4)", { "src/hot.ts": "h" });
    repo.run("push", "--quiet", "--tags", "origin", "promoting:release");
    repo.run("switch", "--quiet", "main");
    repo.commit("feat: more (#3)", { "src/a.ts": "a" });
    repo.run("push", "--quiet", "origin", "main");
    expect(run([]).code).toBe(0);
    const body = written()?.input as string;
    expect(body).toContain("A hotfix whose release never ran");
    ghAnswers["pr list"] = ok(
      JSON.stringify([{ url: "https://github.com/example/project/pull/9", body }])
    );
    repo.run("switch", "--quiet", "-c", "pull", "origin/release");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge main into release", "main");
    expect(run(["--check"]).output.outs).toEqual(["The release matches main."]);
  });

  it("says when main does not merge into the release branch", () => {
    promoted();
    repo.run("fetch", "--quiet", "origin", "release");
    repo.run("switch", "--quiet", "-c", "promoting", "origin/release");
    repo.commit("fix: on release (#5)", { "package.json": "{}" });
    repo.run("push", "--quiet", "origin", "promoting:release");
    repo.run("switch", "--quiet", "main");
    expect(run([]).output.errs).toEqual([
      "Could not open the release: origin/main does not merge into origin/release: they conflict",
    ]);
  });

  it("passes its check while its body is what main plans, and fails it once main moves on", () => {
    promoted();
    expect(run([]).code).toBe(0);
    const body = written()?.input;
    ghAnswers["pr list"] = ok(JSON.stringify([{ body: body?.replaceAll("\n", "\r\n") }]));
    expect(run(["--check"]).output.outs).toEqual(["The release matches main."]);
    repo.commit("feat: more (#3)", { "src/a.ts": "a" });
    repo.run("push", "--quiet", "origin", "main");
    expect(run(["--check"]).output.errs).toEqual([
      "The release pull request's versions and notes are not what main now plans.",
      "Run koodauspaja-release-pr again to rebuild the release from the branch as it is now.",
    ]);
  });

  it("shows where it would open on a dry run, and refuses a pre-release", () => {
    promoted();
    expect(run(["--dry-run"]).output.outs.at(-1)).toBe(
      "Would open main into release: chore: release app 0.1.0"
    );
    expect(run(["--pre", "rc"]).output.errs).toEqual([
      "A promoted release takes no pre-release: its versions live in tags only it makes.",
    ]);
  });

  it("takes the labels of the issues it closes, the kinds left out, and goes on the board", () => {
    promoted({
      labels: { except: ["chore"] },
      board: { project: "example/2", status: "In Progress" },
    });
    repo.commit("chore: tidy (#3)", { "notes.txt": "n" });
    repo.run("push", "--quiet", "origin", "main");
    const graphql: Ran[] = [
      labelled({ closingIssuesReferences: { nodes: [labels("ui", "chore", "api")] } }),
      {
        ok: false,
        stdout: "",
        stderr: "Could not resolve to an issue or pull request with the number of 1.",
      },
      labelled(null),
    ];
    const given = deps();
    const gh = given.gh;
    given.gh = (args, input) => {
      if (args[0] === "api") return graphql.shift() as Ran;
      return gh(args, input);
    };
    ghAnswers["project view"] = ok('{"id":"P1"}');
    ghAnswers["project field-list"] = ok(
      '{"fields":[{"id":"F1","name":"Status","options":[{"id":"O1","name":"In Progress"}]}]}'
    );
    ghAnswers["project item-add"] = ok('{"id":"I1"}');
    ghAnswers["project item-edit"] = ok("{}");
    expect(run([], given).code).toBe(0);
    const pull = written()?.args ?? [];
    const at = pull.indexOf("--label");
    expect(pull.slice(at, at + 2)).toEqual(["--label", "api,ui"]);
    expect(ghCalls.at(-1)?.args).toEqual([
      "project",
      "item-edit",
      "--id",
      "I1",
      "--project-id",
      "P1",
      "--field-id",
      "F1",
      "--single-select-option-id",
      "O1",
      "--format",
      "json",
    ]);
  });

  it("never takes a fork's branch of the same name for the release", () => {
    promoted();
    ghAnswers["pr list"] = ok(
      JSON.stringify([
        { url: "https://github.com/example/project/pull/8", body: "", isCrossRepository: true },
        { url: "https://github.com/example/project/pull/9", body: "", isCrossRepository: false },
      ])
    );
    expect(run([]).output.outs.at(-1)).toBe("Rebuilt https://github.com/example/project/pull/9");
  });

  it("adds the labels when it rebuilds the one open", () => {
    promoted({ labels: { except: [] } });
    repo.commit("chore: tidy, naming nothing", { "notes.txt": "n" });
    repo.run("push", "--quiet", "origin", "main");
    ghAnswers["pr list"] = ok('[{"url":"https://github.com/example/project/pull/9"}]');
    ghAnswers["api graphql"] = labelled(labels("ui"));
    expect(run([]).output.outs.at(-1)).toBe("Rebuilt https://github.com/example/project/pull/9");
    expect(written()?.args.slice(0, 7)).toEqual([
      "pr",
      "edit",
      "https://github.com/example/project/pull/9",
      "--repo",
      "example/project",
      "--add-label",
      "ui",
    ]);
  });

  it("opens nothing when it cannot read a label or use the board", () => {
    promoted({ labels: { except: [] } });
    ghAnswers["api graphql"] = { ok: false, stdout: "", stderr: "rate limited" };
    expect(run([]).output.errs).toEqual([
      "Could not open the release: GitHub could not say what #1 is labelled: rate limited",
    ]);
    promoted({ board: { project: "example/2", status: "Shipping" } });
    ghAnswers["project view"] = ok('{"id":"P1"}');
    ghAnswers["project field-list"] = ok('{"fields":[{"id":"F1","name":"Status","options":[]}]}');
    expect(run([]).output.errs).toEqual([
      "Could not open the release: the board example/2 has no status Shipping",
    ]);
    ghAnswers["project view"] = { ok: false, stdout: "", stderr: "no access" };
    expect(run([]).output.errs).toEqual([
      "Could not open the release: gh project view failed: no access",
    ]);
    expect(written()).toBeUndefined();
  });
});
