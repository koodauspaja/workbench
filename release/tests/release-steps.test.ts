/**
 * Releasing each part from a real repository and its `origin`, npm and
 * GitHub's CLI given by the test: a new release, a pre-release, a half-done
 * one, an older version refused without stopping the others.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Ran } from "../../shared/process.ts";
import {
  type Deps,
  defaultDeps,
  runCommand,
  startCommand,
  taggerOf,
  USAGE,
  versionCommit,
} from "../release-steps.ts";
import { makeRepo, manifest, type Repo, recorder } from "./repo.ts";

/**
 * Two parts: `app`, published to npm, its tests left out; `tool`, a plugin
 * npm does not publish.
 *
 * decisions/027-release-tool.md
 */
const SETTINGS = JSON.stringify({
  repository: "example/project",
  parts: [
    { folder: "app", exclude: ["app/tests"] },
    { folder: "tool", manifest: "tool/plugin.json" },
  ],
});

/**
 * A command's answer: success with `stdout`, or failure with `stderr`.
 *
 * decisions/027-release-tool.md
 */
const ok = (stdout = ""): Ran => ({ ok: true, stdout, stderr: "" });
const failed = (stderr: string): Ran => ({ ok: false, stdout: "", stderr });

let repo: Repo;
let calls: string[];
let answers: Record<string, Ran>;

beforeEach(() => {
  repo = makeRepo();
  calls = [];
  answers = {};
  repo.commit("feat: start (#1)", {
    "release-parts.json": SETTINGS,
    "app/package.json": manifest("@example/app", "0.1.0"),
    "app/CHANGELOG.md": "# Changelog\n\n## 0.1.0 (2026-12-20)\n\n### Features\n\n- Start\n",
    "tool/plugin.json": manifest("tool", "0.0.0"),
  });
  repo.run("push", "--quiet", "origin", "main");
});

afterEach(() => {
  repo.remove();
  vi.restoreAllMocks();
});

/**
 * Dependencies on the test repository. npm and the CLI answer from `answers`
 * by their first two arguments, and by default as for a version not yet
 * released.
 *
 * decisions/027-release-tool.md
 */
function deps(): Deps {
  const answer = (program: string, args: readonly string[], fallback: Ran) => {
    const key = `${program} ${args.slice(0, 2).join(" ")}`;
    calls.push(`${program} ${args.join(" ")}`);
    return answers[key] ?? fallback;
  };
  return {
    git: repo.git,
    today: () => "2026-12-25",
    tagger: {},
    npm: (args) => answer("npm", args, args[0] === "view" ? failed("npm error code E404") : ok()),
    gh: (args, input) => {
      if (input !== undefined) calls.push(`notes: ${input}`);
      return answer("gh", args, args[1] === "view" ? failed("release not found") : ok());
    },
    readFile: (path) => {
      try {
        return readFileSync(join(repo.dir, path), "utf8");
      } catch {
        return null;
      }
    },
  };
}

/**
 * Runs the command at the repository's head.
 *
 * decisions/027-release-tool.md
 */
function run(args: string[] = [], env: Record<string, string> = {}) {
  const output = recorder();
  const code = runCommand(
    ["node", "release", ...args],
    { GITHUB_SHA: repo.run("rev-parse", "HEAD"), ...env },
    deps(),
    output
  );
  return { code, output };
}

/**
 * The tags `origin` has.
 *
 * decisions/027-release-tool.md
 */
const originTags = () =>
  repo
    .run("ls-remote", "--tags", "--refs", "origin")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("refs/tags/")[1]);

describe("runCommand", () => {
  it("publishes, tags and writes the release of a new version, notes from its changelog", () => {
    const { code, output } = run();
    expect(code).toBe(0);
    expect(calls).toEqual([
      "npm view @example/app@0.1.0 version --registry=https://registry.npmjs.org/ --@example:registry=https://registry.npmjs.org/",
      `npm publish --ignore-scripts --registry=https://registry.npmjs.org/ --@example:registry=https://registry.npmjs.org/ ${resolve("app")}`,
      "notes: ### Features\n\n- Start",
      "gh release create app--v0.1.0 --repo example/project --verify-tag --title app--v0.1.0 --notes-file -",
    ]);
    expect(originTags()).toEqual(["app--v0.1.0"]);
    expect(output.outs).toEqual([
      "app: app--v0.1.0: publish, tag, release",
      "tool: 0.0.0 is the placeholder, never released",
    ]);
  });

  it("publishes a pre-release under next, and marks its GitHub release", () => {
    repo.run("tag", "app--v0.1.0");
    repo.commit("feat: try (#2)", { "app/package.json": manifest("@example/app", "0.2.0-rc.1") });
    expect(run().code).toBe(0);
    expect(calls).toContain(
      `npm publish --ignore-scripts --registry=https://registry.npmjs.org/ --@example:registry=https://registry.npmjs.org/ --tag next ${resolve("app")}`
    );
    expect(calls.at(-1)).toMatch(/--notes-file - --prerelease$/);
    expect(calls).toContain(
      "notes: ### Features\n\n- Try ([#2](https://github.com/example/project/pull/2))"
    );
  });

  it("releases a part npm does not publish with no npm step", () => {
    repo.commit("feat: tool (#3)", { "tool/plugin.json": manifest("tool", "0.1.0") });
    expect(run().code).toBe(0);
    expect(calls.filter((call) => call.startsWith("npm") && call.includes("tool"))).toEqual([]);
    expect(originTags()).toContain("tool--v0.1.0");
  });

  it("refuses an older version without stopping the other parts", () => {
    repo.run("tag", "app--v0.2.0");
    repo.commit("feat: tool (#3)", { "tool/plugin.json": manifest("tool", "0.1.0") });
    const { code, output } = run();
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      "app: refused: 0.1.0 is below 0.2.0, already released; a version is never released after a newer one",
    ]);
    expect(output.outs).toEqual(["tool: tool--v0.1.0: tag, release"]);
  });

  it("finishes a half-done release on a rerun", () => {
    repo.run("tag", "app--v0.1.0");
    answers["npm view @example/app@0.1.0"] = ok("0.1.0\n");
    const { code, output } = run();
    expect(code).toBe(0);
    expect(output.outs[0]).toBe("app: app--v0.1.0: release");
  });

  it("finishes it from a later commit that changed only what the part leaves out", () => {
    repo.run("tag", "app--v0.1.0");
    repo.commit("test: cover (#4)", { "app/tests/a.test.js": "t" });
    answers["npm view @example/app@0.1.0"] = ok("0.1.0\n");
    expect(run().output.outs[0]).toBe("app: app--v0.1.0: release");
  });

  it("refuses to finish it from a commit where the part differs", () => {
    repo.run("tag", "app--v0.1.0");
    const tagged = repo.run("rev-parse", "HEAD");
    repo.commit("feat: more (#5)", { "app/index.js": "5" });
    const { code, output } = run();
    expect(code).toBe(1);
    expect(output.errs).toEqual([
      `app: refused: app--v0.1.0 is for ${tagged}, where app differ from this commit's; rerun the release of that commit`,
    ]);
  });

  it("tags the commit that set a version when a later run releases it", () => {
    const setBy = repo.run("rev-parse", "HEAD");
    repo.commit("docs: elsewhere (#7)", { "README.md": "r" });
    expect(run().output.outs[0]).toBe("app: app--v0.1.0: publish, tag, release");
    expect(repo.run("rev-list", "-n", "1", "app--v0.1.0")).toBe(setBy);
  });

  it("refuses a version a later run reaches after the part changed", () => {
    const setBy = repo.run("rev-parse", "HEAD");
    repo.commit("feat: more (#8)", { "app/index.js": "8" });
    expect(run().output.errs).toEqual([
      `app: refused: app--v0.1.0 is for ${setBy}, where app differ from this commit's; rerun the release of that commit`,
    ]);
    expect(originTags()).toEqual([]);
  });

  it("takes the commit being released when none set the version", () => {
    const head = repo.run("rev-parse", "HEAD");
    expect(versionCommit(repo.git, "app/package.json", "9.9.9", head)).toBe(head);
  });

  it("never takes a commit that only reformatted the version for the one that set it", () => {
    const setBy = repo.run("rev-parse", "HEAD");
    repo.commit("feat: more (#8)", { "app/index.js": "8" });
    repo.commit("style: reformat (#9)", {
      "app/package.json": '{"name":"@example/app","version":"0.1.0","private":false}\n',
    });
    expect(run().output.errs).toEqual([
      `app: refused: app--v0.1.0 is for ${setBy}, where app differ from this commit's; rerun the release of that commit`,
    ]);
  });

  it("skips a version fully released", () => {
    repo.run("tag", "app--v0.1.0");
    answers["npm view @example/app@0.1.0"] = ok("0.1.0\n");
    answers["gh release view"] = ok("{}");
    expect(run().output.outs[0]).toBe("app: app--v0.1.0 is already released");
  });

  it("writes a release's notes from everything since the release before its pre-releases", () => {
    repo.run("tag", "app--v0.1.0");
    repo.commit("feat: try (#2)", { "app/package.json": manifest("@example/app", "0.2.0-rc.1") });
    repo.run("tag", "app--v0.2.0-rc.1");
    repo.commit("fix: settle (#3)", {
      "app/package.json": manifest("@example/app", "0.2.0"),
      "app/CHANGELOG.md": "# Changelog\n",
    });
    expect(run().code).toBe(0);
    expect(calls.find((call) => call.startsWith("notes:"))).toContain("- Try ([#2]");
  });

  it("never counts a tag on a branch not merged", () => {
    repo.run("switch", "--quiet", "-c", "side");
    repo.commit("feat: elsewhere", { "app/side.js": "s" });
    repo.run("tag", "app--v0.9.0");
    repo.run("switch", "--quiet", "main");
    expect(run().output.outs[0]).toBe("app: app--v0.1.0: publish, tag, release");
  });

  it("publishes from the folder of a manifest set elsewhere", () => {
    repo.commit("chore: move the manifest", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        parts: [{ folder: "lib", manifest: "lib/pkg/package.json" }],
      }),
      "lib/pkg/package.json": manifest("lib", "0.1.0"),
    });
    expect(run().code).toBe(0);
    expect(calls).toContain("npm view lib@0.1.0 version --registry=https://registry.npmjs.org/");
    expect(calls).toContain(
      `npm publish --ignore-scripts --registry=https://registry.npmjs.org/ ${resolve("lib/pkg")}`
    );
  });

  it("reads an older manifest leniently, and takes only a commit setting the top-level version", () => {
    const set = (message: string, text: string) => repo.commit(message, { "lib/m.json": text });
    set("chore: start", "not JSON");
    const versioned = set("chore: version it", '{"name":"lib","version":"0.1.0"}');
    expect(versionCommit(repo.git, "lib/m.json", "0.1.0", versioned)).toBe(versioned);
    set("chore: nest", '{"version":"0.1.0","nested":{"version":"0.2.0"}}');
    const raised = set("chore: raise", '{"version":"0.2.0","nested":{}}');
    const later = repo.commit("chore: later", { "other.txt": "o" });
    expect(versionCommit(repo.git, "lib/m.json", "0.2.0", later)).toBe(raised);
  });

  it("finds the commit that set a version in a manifest marked binary", () => {
    repo.commit("chore: mark it", { ".gitattributes": "lib/m.json -diff\n" });
    const versioned = repo.commit("chore: version it", { "lib/m.json": '{"version":"0.1.0"}' });
    const later = repo.commit("chore: later", { "other.txt": "o" });
    expect(versionCommit(repo.git, "lib/m.json", "0.1.0", later)).toBe(versioned);
  });

  it("refuses a prefix a part sets beside another's, even while its manifest is broken", () => {
    repo.commit("chore: a second part", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        parts: [{ folder: "app" }, { folder: "lib", tagPrefix: "app--v" }],
      }),
      "lib/package.json": "{",
    });
    expect(run().output.errs).toEqual(["Could not release: two parts are tagged app--v…"]);
  });

  it("fails only the part whose manifest cannot be used", () => {
    repo.commit("chore: a second part", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        parts: [{ folder: "app" }, { folder: "lib" }],
      }),
      "lib/package.json": manifest("lib", "0.1.0+b"),
    });
    const { code, output } = run();
    expect(code).toBe(1);
    expect(output.outs).toEqual(["app: app--v0.1.0: publish, tag, release"]);
    expect(output.errs).toEqual([
      "lib: failed: lib/package.json: a release version has no build metadata",
    ]);
  });

  it("refuses two parts tagged alike", () => {
    repo.commit("chore: a second part", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        parts: [{ folder: "app" }, { folder: "lib", tagPrefix: "app--v" }],
      }),
      "lib/package.json": manifest("lib", "0.1.0"),
    });
    expect(run().output.errs).toEqual(["Could not release: two parts are tagged app--v…"]);
  });

  it("never takes a commit setting a nested version for the one that set it", () => {
    const setBy = repo.run("rev-parse", "HEAD");
    repo.commit("feat: nest (#9)", {
      "app/index.js": "9",
      "app/package.json": `${JSON.stringify(
        { name: "@example/app", version: "0.1.0", nested: { version: "0.1.0" } },
        null,
        2
      )}\n`,
    });
    expect(run().output.errs).toEqual([
      `app: refused: app--v0.1.0 is for ${setBy}, where app differ from this commit's; rerun the release of that commit`,
    ]);
  });

  it("writes notes from the commits when the changelog has no entry for the version", () => {
    repo.run("tag", "app--v0.1.0");
    repo.commit("fix: mend (#6)", {
      "app/package.json": manifest("@example/app", "0.1.1"),
      "app/CHANGELOG.md": "# Changelog\n",
    });
    expect(run().code).toBe(0);
    expect(calls).toContain(
      "notes: ### Fixes\n\n- Mend ([#6](https://github.com/example/project/pull/6))"
    );
  });

  it("writes a first release's notes from all the part's commits", () => {
    repo.commit("chore: drop the changelog", {
      "app/CHANGELOG.md": "",
      "app/package.json": manifest("@example/app", "0.1.1"),
    });
    expect(run().code).toBe(0);
    expect(calls).toContain(
      "notes: ### Features\n\n- Start ([#1](https://github.com/example/project/pull/1))\n\n### Other changes\n\n- Drop the changelog"
    );
  });

  it.each([
    [
      "npm cannot say what it has",
      "npm view @example/app@0.1.0",
      failed("network down"),
      "npm could not say whether it has @example/app@0.1.0: network down",
    ],
    ["publishing fails", "npm publish --ignore-scripts", failed("403"), "npm publish failed: 403"],
    [
      "the GitHub release fails",
      "gh release create",
      failed("422"),
      "gh release create failed: 422",
    ],
  ])("fails the part when %s", (_case, key, answer, message) => {
    answers[key] = answer;
    const { code, output } = run();
    expect(code).toBe(1);
    expect(output.errs).toEqual([`app: failed: ${message}`]);
  });

  it("fails the part when GitHub cannot say whether a release exists", () => {
    repo.run("tag", "app--v0.1.0");
    answers["gh release view"] = failed("HTTP 500");
    expect(run().output.errs).toEqual([
      "app: failed: GitHub could not say whether app--v0.1.0 has a release: HTTP 500",
    ]);
  });

  it("leaves a part without a manifest", () => {
    repo.run("rm", "--quiet", "tool/plugin.json");
    expect(run().output.outs).toContain("tool: no manifest at tool/plugin.json yet");
  });

  it("releases HEAD when no commit is named", () => {
    expect(run([], { GITHUB_SHA: "" }).code).toBe(0);
  });

  it.each([
    [
      "a commit that is no id",
      { GITHUB_SHA: "main" },
      "Could not release: main is not a commit id",
    ],
  ])("says why it could not release: %s", (_case, env, message) => {
    expect(run([], env).output.errs).toEqual([message]);
  });

  it("says so without its settings", () => {
    repo.run("rm", "--quiet", "release-parts.json");
    expect(run().output.errs).toEqual(["Could not release: no release-parts.json here"]);
  });

  it("prints its usage for any argument", () => {
    const { code, output } = run(["--now"]);
    expect([code, output.errs]).toEqual([1, [USAGE]]);
  });
});

describe("the defaults", () => {
  it("reads a file in this folder, nothing when it is not there, and throws when unreadable", () => {
    expect(defaultDeps.readFile("release-parts.json")).toContain('"repository"');
    expect(defaultDeps.readFile("no-such-file")).toBeNull();
    expect(() => defaultDeps.readFile("release")).toThrow("EISDIR");
  });

  it("runs on this process's arguments", async () => {
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "release", "--now"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});

describe("a promoted app", () => {
  /**
   * The app's settings: the whole repository, its version in its `v` tags,
   * releases promoted into `release`.
   *
   * decisions/052-release-apps.md
   */
  function promoted() {
    repo.commit("feat: the app (#2)", {
      "release-parts.json": JSON.stringify({
        repository: "example/project",
        promoteTo: "release",
        parts: [{ folder: ".", versionFrom: "tags", tagPrefix: "v" }],
      }),
      "package.json": JSON.stringify({ name: "app", private: true }),
    });
    onRelease();
  }

  /**
   * Puts `HEAD` on origin's release branch, as a promotion would.
   *
   * decisions/052-release-apps.md
   */
  function onRelease() {
    repo.run("push", "--quiet", "--force", "origin", "HEAD:main", "HEAD:release");
    repo.run("fetch", "--quiet", "origin", "+refs/heads/*:refs/remotes/origin/*");
  }

  it("tags its first release on the commit, annotated, and writes its release from its commits", () => {
    promoted();
    const { code, output } = run();
    expect([code, output.outs]).toEqual([0, ["the repository: v0.1.0: tag, release"]]);
    expect(repo.run("cat-file", "-t", "v0.1.0")).toBe("tag");
    expect(repo.run("rev-list", "-n", "1", "v0.1.0")).toBe(repo.run("rev-parse", "HEAD"));
    expect(calls.filter((call) => call.startsWith("npm"))).toEqual([]);
    expect(calls.find((call) => call.startsWith("notes:"))).toContain("- The app ([#2]");
  });

  it("raises the version from the commits since its latest tag", () => {
    promoted();
    repo.run("tag", "v0.1.0");
    repo.commit("feat: more (#3)", { "src/a.ts": "a" });
    onRelease();
    expect(run().output.outs).toEqual(["the repository: v0.2.0: tag, release"]);
  });

  it("finishes a release whose tag is on the commit, and skips one done", () => {
    promoted();
    repo.run("tag", "v0.1.0");
    expect(run().output.outs).toEqual(["the repository: v0.1.0: release"]);
    answers["gh release view"] = ok("{}");
    expect(run().output.outs).toEqual(["the repository: v0.1.0 is already released"]);
    repo.run("switch", "--quiet", "-c", "squashing");
    const squashed = repo.commit("feat: more, squashed (#5)", { "notes.txt": "n" });
    repo.run("push", "--quiet", "--force", "origin", "HEAD:release");
    repo.run("fetch", "--quiet", "origin", "+refs/heads/release:refs/remotes/origin/release");
    expect(run().output.errs).toEqual([
      `Could not release: ${squashed} is neither a merge nor main's: merge into release with a merge commit, then rerun`,
    ]);
  });

  it("releases a promotion merged with a merge commit, tagging the merge", () => {
    promoted();
    repo.run("tag", "v0.1.0");
    repo.commit("fix: mend (#6)", { "src/m.ts": "m" });
    repo.run("push", "--quiet", "origin", "HEAD:main");
    repo.run("switch", "--quiet", "-c", "promoting", "origin/release");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge main into release", "main");
    repo.run("push", "--quiet", "origin", "HEAD:release");
    repo.run("fetch", "--quiet", "origin", "+refs/heads/*:refs/remotes/origin/*");
    expect(run().output.outs).toEqual(["the repository: v0.1.1: tag, release"]);
    expect(repo.run("rev-list", "-n", "1", "v0.1.1")).toBe(repo.run("rev-parse", "HEAD"));
  });

  it("releases a hotfix merged into the release branch alone", () => {
    promoted();
    repo.run("tag", "v0.1.0");
    repo.run("switch", "--quiet", "-c", "hotfix");
    repo.commit("fix: hot (#7)", { "src/h.ts": "h" });
    repo.run("switch", "--quiet", "-c", "releasing", "origin/release");
    repo.run("merge", "--quiet", "--no-ff", "-m", "Merge hotfix into release", "hotfix");
    repo.run("push", "--quiet", "origin", "HEAD:release");
    repo.run("fetch", "--quiet", "origin", "+refs/heads/*:refs/remotes/origin/*");
    expect(run().output.outs).toEqual(["the repository: v0.1.1: tag, release"]);
  });

  it("releases only a commit on the release branch", () => {
    promoted();
    const elsewhere = repo.commit("feat: not promoted (#4)", { "src/b.ts": "b" });
    expect(run().output.errs).toEqual([
      `Could not release: ${elsewhere} is not on release, which releases are promoted into`,
    ]);
  });

  it("names the tagger it is given, GitHub's Actions bot in a workflow", () => {
    promoted();
    const given = {
      ...deps(),
      tagger: { GIT_COMMITTER_NAME: "Bot", GIT_COMMITTER_EMAIL: "bot@example.com" },
    };
    const env = { GITHUB_SHA: repo.run("rev-parse", "HEAD") };
    expect(runCommand(["node", "release"], env, given, recorder())).toBe(0);
    expect(repo.run("for-each-ref", "--format=%(taggername)", "refs/tags/v0.1.0")).toBe("Bot");
    expect(taggerOf({ GITHUB_ACTIONS: "true" }).GIT_COMMITTER_NAME).toBe("github-actions[bot]");
    expect(taggerOf({})).toEqual({});
  });
});
