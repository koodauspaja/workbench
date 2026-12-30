/**
 * Reading `release-parts.json`: its defaults, and a refusal saying what is
 * wrong for anything it cannot use.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isRepository, isRepositoryPath, parseSettings } from "../settings.ts";

/**
 * Settings text with `parts` and anything else given.
 *
 * decisions/027-release-tool.md
 */
const text = (more: Record<string, unknown>) =>
  JSON.stringify({ repository: "example/project", parts: [{ folder: "app" }], ...more });

describe("parseSettings", () => {
  it("fills in the defaults: main, the folder's package.json, the folder alone, the name's tag", () => {
    expect(parseSettings(text({}))).toEqual({
      repository: "example/project",
      branch: "main",
      promoteTo: null,
      labelsExcept: null,
      board: null,
      parts: [
        {
          folder: "app",
          manifest: "app/package.json",
          changelog: "app/CHANGELOG.md",
          paths: ["app"],
          exclude: [],
          tagPrefix: null,
          versionFrom: "manifest",
          firstVersion: "0.1.0",
        },
      ],
    });
  });

  it("keeps what a part sets", () => {
    const part = {
      folder: "plugin",
      manifest: "plugin/.claude-plugin/plugin.json",
      paths: ["plugin", "shared"],
      exclude: ["plugin/tests"],
      tagPrefix: "v",
      firstVersion: "1.0.0",
    };
    expect(parseSettings(text({ branch: "trunk", parts: [part] }))).toEqual({
      repository: "example/project",
      branch: "trunk",
      promoteTo: null,
      labelsExcept: null,
      board: null,
      parts: [{ ...part, changelog: "plugin/CHANGELOG.md", versionFrom: "manifest" }],
    });
  });

  it("reads a promoted app's: the whole repository, its version from its tags, labels and a board", () => {
    const app = { folder: ".", versionFrom: "tags", tagPrefix: "v" };
    const settings = parseSettings(
      text({
        promoteTo: "release",
        labels: { except: ["chore"] },
        board: { project: "example/2", status: "In Progress" },
        parts: [app],
      })
    );
    expect(settings).toMatchObject({
      promoteTo: "release",
      labelsExcept: ["chore"],
      board: { owner: "example", number: 2, status: "In Progress" },
      parts: [{ ...app, manifest: "package.json", changelog: "CHANGELOG.md", paths: ["."] }],
    });
  });

  it("reads workbench's own", () => {
    const own = readFileSync(resolve(import.meta.dirname, "../../release-parts.json"), "utf8");
    expect(parseSettings(own).parts.map((part) => part.folder)).toEqual([
      "presets",
      "checks",
      "release",
      "plugin",
      "ci",
    ]);
  });

  it.each([
    ["not JSON", "{", "release-parts.json is not JSON"],
    ["not an object", "[]", "must hold an object"],
    ["an unknown setting", text({ tags: true }), "has no setting tags"],
    [
      "no repository",
      JSON.stringify({ parts: [{ folder: "a" }] }),
      "repository must be owner/name",
    ],
    ["a bad repository", text({ repository: "a/b/c" }), "repository must be owner/name"],
    ["a bad branch", text({ branch: "-x" }), "branch must be a branch name"],
    ["a branch with two dots", text({ branch: "a..b" }), "branch must be a branch name"],
    ["a branch ending in a slash", text({ branch: "a/" }), "branch must be a branch name"],
    ["a branch that is no string", text({ branch: 1 }), "branch must be a branch name"],
    ["no parts", text({ parts: [] }), "parts must list at least one part"],
    ["parts that are no list", text({ parts: {} }), "parts must list at least one part"],
    ["a part that is no object", text({ parts: ["app"] }), "parts[0] must be an object"],
    [
      "an unknown part setting",
      text({ parts: [{ folder: "a", npm: true }] }),
      "parts[0] has no setting npm",
    ],
    ["a folder outside", text({ parts: [{ folder: "../a" }] }), "parts[0].folder must be a folder"],
    ["no folder", text({ parts: [{}] }), "parts[0].folder must be a folder"],
    [
      "a bad manifest",
      text({ parts: [{ folder: "a", manifest: "/a.json" }] }),
      "parts[0].manifest must be a file",
    ],
    [
      "a manifest that is no string",
      text({ parts: [{ folder: "a", manifest: 1 }] }),
      "parts[0].manifest must be a file",
    ],
    [
      "a bad tag prefix",
      text({ parts: [{ folder: "a", tagPrefix: "a b" }] }),
      "parts[0].tagPrefix must be",
    ],
    [
      "a tag prefix that is no string",
      text({ parts: [{ folder: "a", tagPrefix: 1 }] }),
      "parts[0].tagPrefix must be",
    ],
    ["no paths", text({ parts: [{ folder: "a", paths: [] }] }), "parts[0].paths must list"],
    [
      "paths that are no list",
      text({ parts: [{ folder: "a", paths: "a" }] }),
      "parts[0].paths must be a list",
    ],
    [
      "a path outside",
      text({ parts: [{ folder: "a", exclude: ["a/../b"] }] }),
      "parts[0].exclude must be a list",
    ],
    [
      "a bad version source",
      text({ parts: [{ folder: "a", versionFrom: "git" }] }),
      "versionFrom must be",
    ],
    [
      "a first version that is a pre-release",
      text({ parts: [{ folder: "a", firstVersion: "1.0.0-rc.1" }] }),
      "firstVersion must be",
    ],
    [
      "a first version that is none",
      text({ parts: [{ folder: "a", firstVersion: 1 }] }),
      "firstVersion must be",
    ],
    [
      "the placeholder as a first version",
      text({ parts: [{ folder: "a", firstVersion: "0.0.0" }] }),
      "firstVersion must be",
    ],
    [
      "build metadata in a first version",
      text({ parts: [{ folder: "a", firstVersion: "1.0.0+b" }] }),
      "firstVersion must be",
    ],
    [
      "a release branch that is the main one",
      text({ promoteTo: "main" }),
      "promoteTo must be a branch other than main",
    ],
    ["a release branch that is no branch", text({ promoteTo: "-x" }), "promoteTo must be"],
    ["labels that list nothing", text({ labels: ["chore"] }), "labels must list"],
    ["labels that are no names", text({ labels: { except: [1] } }), "labels must list"],
    ["a board with no status", text({ board: { project: "example/2" } }), "board must name"],
    [
      "a board with no number",
      text({ board: { project: "example", status: "Ready" } }),
      "board must name",
    ],
    ["a board that is no object", text({ board: "example/2" }), "board must name"],
    [
      "a version in tags with nothing promoted",
      text({ parts: [{ folder: "a", versionFrom: "tags" }] }),
      "a takes its version from its tags, which needs promoteTo set",
    ],
    [
      "a version in a manifest with releases promoted",
      text({ promoteTo: "release" }),
      "app takes its version from its manifest, which needs promoteTo unset",
    ],
    [
      "a folder listed twice",
      text({ parts: [{ folder: "a" }, { folder: "a" }] }),
      "a is listed twice",
    ],
  ])("refuses %s", (_case, given, message) => {
    expect(() => parseSettings(given)).toThrow(message);
  });
});

describe("isRepositoryPath", () => {
  it.each(["checks", "plugin/.claude-plugin/plugin.json", "a/b-c_d.e", "@scope/x"])(
    "takes %j",
    (path) => {
      expect(isRepositoryPath(path)).toBe(true);
    }
  );

  it.each(["", "/a", "a/", "a//b", "./a", "a/..", "-a", "a b", "a*", ":(top)a"])(
    "refuses %j",
    (path) => {
      expect(isRepositoryPath(path)).toBe(false);
    }
  );
});

describe("isRepository", () => {
  it("takes owner/name, neither only dots", () => {
    expect(isRepository("example/project.js")).toBe(true);
    expect(isRepository("example/..")).toBe(false);
    expect(isRepository("example")).toBe(false);
  });
});
