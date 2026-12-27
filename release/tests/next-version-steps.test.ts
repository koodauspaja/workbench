/**
 * Reading each part from a real repository, and the print command.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  defaultDeps,
  type Git,
  gitOutput,
  isRef,
  mergedTags,
  partCommits,
  partState,
  pathspecs,
  planAt,
  promotion,
  readOptions,
  runCommand,
  settingsAt,
  showFile,
  startCommand,
  USAGE,
} from "../next-version-steps.ts";
import type { PartSettings } from "../settings.ts";
import { makeRepo, manifest, type Repo, recorder } from "./repo.ts";

/**
 * The settings the test repository keeps: one part, `app`, its tests left out.
 *
 * decisions/027-release-tool.md
 */
const SETTINGS = JSON.stringify({
  repository: "example/project",
  parts: [
    { folder: "app", exclude: ["app/tests"] },
    { folder: "lib", tagPrefix: "lib-" },
  ],
});

/**
 * The `app` part as the settings read it.
 *
 * decisions/027-release-tool.md
 */
const app: PartSettings = {
  folder: "app",
  manifest: "app/package.json",
  paths: ["app"],
  exclude: ["app/tests"],
  tagPrefix: null,
  changelog: "app/CHANGELOG.md",
  versionFrom: "manifest",
  firstVersion: "0.1.0",
};

let repo: Repo;

beforeEach(() => {
  repo = makeRepo();
  repo.commit("feat: start the app (#1)", {
    "release-parts.json": SETTINGS,
    "app/package.json": manifest("@example/app", "0.0.0"),
    "app/index.js": "1",
  });
});

afterEach(() => {
  repo.remove();
  vi.restoreAllMocks();
});

/**
 * Dependencies running git in the test repository.
 *
 * decisions/027-release-tool.md
 */
const deps = () => ({ git: repo.git, today: () => "2026-12-25" });

describe("reading git", () => {
  it("runs the test repository's git, failing the test when git fails", () => {
    expect(() => repo.run("no-such-command")).toThrow("git no-such-command:");
  });

  it("answers git's output, and throws with what git said", () => {
    expect(gitOutput(repo.git, ["rev-parse", "--abbrev-ref", "HEAD"]).trim()).toBe("main");
    expect(() => gitOutput(repo.git, ["rev-parse", "nowhere"])).toThrow("git rev-parse failed:");
  });

  it("reads a file at a commit, or nothing when it has none", () => {
    expect(showFile(repo.git, "HEAD", "app/index.js")).toBe("1");
    expect(showFile(repo.git, "HEAD", "app/none.js")).toBeNull();
  });

  it("reads a file from the repository's top, whatever folder git runs in", () => {
    const inApp: Git = (args, input, env) => repo.git(["-C", "app", ...args], input, env);
    expect(showFile(inApp, "HEAD", "app/index.js")).toBe("1");
  });

  it("leaves the release tool's own commits out of a part's", () => {
    repo.commit("chore: release app 0.1.0 (#2)", {
      "app/package.json": manifest("@example/app", "0.1.0"),
    });
    repo.commit("chore: release each part on a version bump (#3)", { "app/index.js": "3" });
    expect(partCommits(repo.git, null, "HEAD", app).map((commit) => commit.subject)).toEqual([
      "feat: start the app (#1)",
      "chore: release each part on a version bump (#3)",
    ]);
  });

  it("lists a part's commits after a tag, oldest first, its excluded paths, other paths and merges aside", () => {
    repo.run("tag", "app--v0.1.0");
    repo.commit("fix: mend the app (#2)\n\nWhy it was wrong.", { "app/index.js": "2" });
    repo.commit("test: cover the app", { "app/tests/a.test.js": "t" });
    repo.commit("chore: elsewhere", { "other.txt": "x" });
    repo.run("switch", "--quiet", "-c", "side");
    repo.commit("feat: on a side branch (#3)", { "app/side.js": "s" });
    repo.run("switch", "--quiet", "main");
    repo.commit("docs: say how (#4)", { "app/README.md": "r" });
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge branch 'side'", "side");
    expect(partCommits(repo.git, "app--v0.1.0", "HEAD", app)).toEqual([
      { subject: "fix: mend the app (#2)", body: "Why it was wrong." },
      { subject: "feat: on a side branch (#3)", body: "" },
      { subject: "docs: say how (#4)", body: "" },
    ]);
    expect(partCommits(repo.git, null, "HEAD", app)).toHaveLength(4);
  });

  it("lists only the tags a commit contains", () => {
    repo.run("tag", "app--v0.1.0");
    repo.run("switch", "--quiet", "-c", "side");
    repo.commit("chore: side", { "app/x.js": "x" });
    repo.run("tag", "app--v9.0.0");
    repo.run("switch", "--quiet", "main");
    expect(mergedTags(repo.git, "HEAD")).toEqual(["app--v0.1.0"]);
  });

  it("reads the settings at a commit, and throws without them", () => {
    expect(settingsAt(repo.git, "HEAD").repository).toBe("example/project");
    repo.commit("chore: drop the settings", {});
    repo.run("rm", "--quiet", "release-parts.json");
    repo.run("commit", "--quiet", "-m", "chore: drop them");
    expect(() => settingsAt(repo.git, "HEAD")).toThrow("HEAD has no release-parts.json");
  });
});

describe("partState", () => {
  it("takes a version in tags from the latest tag, over the whole repository", () => {
    const whole = { ...app, folder: ".", manifest: "app/package.json", paths: ["."], exclude: [] };
    const fromTags = { ...whole, versionFrom: "tags" as const, tagPrefix: "v" };
    repo.run("tag", "v1.2.0");
    repo.commit("fix: mend (#2)", { "other.txt": "o" });
    const state = partState(repo.git, "HEAD", fromTags, ["v1.2.0"]);
    expect(state.manifest?.version).toBe("1.2.0");
    expect(state.sinceLatest.map((commit) => commit.subject)).toEqual(["fix: mend (#2)"]);
    expect(pathspecs(fromTags)).toEqual([":(top)"]);
  });

  it("has nothing for a part without a manifest", () => {
    const lib = {
      ...app,
      folder: "lib",
      manifest: "lib/package.json",
      paths: ["lib"],
      exclude: [],
    };
    expect(partState(repo.git, "HEAD", lib, [])).toMatchObject({ manifest: null, released: [] });
  });

  it("reads the commits since the latest release, and since the latest stable one apart", () => {
    repo.run("tag", "app--v0.1.0");
    repo.commit("feat: add (#2)", { "app/index.js": "2" });
    repo.run("tag", "app--v0.2.0-rc.1");
    repo.commit("fix: mend (#3)", { "app/index.js": "3" });
    const tags = mergedTags(repo.git, "HEAD");
    const state = partState(repo.git, "HEAD", app, tags);
    expect(state.sinceLatest.map((commit) => commit.subject)).toEqual(["fix: mend (#3)"]);
    expect(state.sinceStable.map((commit) => commit.subject)).toEqual([
      "feat: add (#2)",
      "fix: mend (#3)",
    ]);
  });
});

describe("planAt", () => {
  it("plans every part at a commit", () => {
    const { settings, plans } = planAt(repo.git, "HEAD", null, "2026-12-25");
    expect(settings.parts).toHaveLength(2);
    expect(plans.map((plan) => plan.status)).toEqual(["release", "no-manifest"]);
  });
});

describe("planAt and the tag prefixes", () => {
  it("plans a promoted app from its merge, made under an identity of its own", () => {
    repo.commit("chore: promote", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        promoteTo: "release",
        parts: [{ folder: ".", versionFrom: "tags", tagPrefix: "v", manifest: "app/package.json" }],
      }),
    });
    repo.run("update-ref", "refs/remotes/origin/release", "HEAD~1");
    repo.run("switch", "--quiet", "-c", "hot", "HEAD~1");
    repo.commit("fix: on release only (#9)", { "hot.txt": "h" });
    repo.run("update-ref", "refs/remotes/origin/release", "HEAD");
    repo.run("switch", "--quiet", "main");
    const merge = promotion(repo.git, "HEAD", "release");
    expect(repo.run("log", "-1", "--format=%an %ae", merge)).toBe(
      "promotion promotion@example.com"
    );
    const output = recorder();
    expect(runCommand(["node", "next-version"], deps(), output)).toBe(0);
    expect(output.outs.join("\n")).toContain("fix: On release only (#9)");
    const refused = recorder();
    expect(runCommand(["node", "next-version", "--pre", "rc"], deps(), refused)).toBe(1);
    expect(refused.errs).toEqual([
      "Could not plan the release: a promoted release takes no pre-release: its versions live in tags only it makes",
    ]);
  });

  it("refuses to plan a promoted release without the release branch fetched", () => {
    repo.commit("chore: promote", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        promoteTo: "release",
        parts: [{ folder: ".", versionFrom: "tags", tagPrefix: "v", manifest: "app/package.json" }],
      }),
    });
    expect(() => planAt(repo.git, "HEAD", null, "2026-12-27")).toThrow(
      "no refs/remotes/origin/release: fetch the branch releases are promoted into"
    );
  });

  it("refuses two parts tagged alike", () => {
    repo.commit("chore: a second part", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        parts: [{ folder: "app" }, { folder: "lib", tagPrefix: "app--v" }],
      }),
      "lib/package.json": manifest("lib", "0.0.0"),
    });
    expect(() => planAt(repo.git, "HEAD", null, "2026-12-25")).toThrow(
      "two parts are tagged app--v…"
    );
  });
});

describe("readOptions", () => {
  it("reads the flags and a commit, HEAD by default", () => {
    expect(readOptions([])).toEqual({
      json: false,
      pre: null,
      ref: "HEAD",
      dryRun: false,
      force: false,
      check: false,
    });
    expect(
      readOptions(["--json", "--pre", "rc", "origin/main", "--dry-run", "--force", "--check"])
    ).toEqual({
      json: true,
      pre: "rc",
      ref: "origin/main",
      dryRun: true,
      force: true,
      check: true,
    });
  });

  it.each([[["--pre"]], [["--pre", "1"]], [["a", "b"]], [["--bogus"]], [["a..b"]]])(
    "refuses %j",
    (args) => {
      expect(readOptions(args)).toBeNull();
    }
  );

  it("takes a ref git cannot read as an option or a range", () => {
    expect(isRef("main~2")).toBe(true);
    expect(isRef("-p")).toBe(false);
    expect(isRef("a..b")).toBe(false);
  });
});

describe("runCommand", () => {
  const run = (args: string[], output = recorder()) =>
    [runCommand(["node", "next-version", ...args], deps(), output), output] as const;

  it("prints each part's plan", () => {
    const [code, output] = run([]);
    expect(code).toBe(0);
    expect(output.outs).toEqual([
      "@example/app: never released -> 0.1.0",
      "  the first release is 0.1.0",
      "  feature: Start the app (#1)",
      "lib: no manifest at lib/package.json yet",
    ]);
  });

  it("prints the plans as JSON", () => {
    const [code, output] = run(["--json"]);
    expect(code).toBe(0);
    expect(JSON.parse(output.outs.join("\n"))[0]).toMatchObject({
      status: "release",
      next: "0.1.0",
    });
  });

  it.each([[["--bogus"]], [["--dry-run"]], [["--force"]], [["--check"]]])(
    "prints its usage for %j",
    (args) => {
      const [code, output] = run(args);
      expect([code, output.errs]).toEqual([1, [USAGE]]);
    }
  );

  it("says why it could not plan", () => {
    const [code, output] = run(["nowhere"]);
    expect(code).toBe(1);
    expect(output.errs[0]).toMatch(/^Could not plan the release: git ls-tree failed:/);
  });
});

describe("the defaults", () => {
  it("runs git and reads today's date", () => {
    expect(defaultDeps.git(["--version"]).stdout).toMatch(/^git version/);
    expect(defaultDeps.today()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("runs on this process's arguments", async () => {
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "next-version", "--bogus"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});
