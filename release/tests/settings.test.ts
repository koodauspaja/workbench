/**
 * Reading `release-parts.json`: its defaults, and a refusal saying what is
 * wrong for anything it cannot use.
 *
 * decisions/027-release-tool.md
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
      parts: [
        {
          folder: "app",
          manifest: "app/package.json",
          paths: ["app"],
          exclude: [],
          tagPrefix: null,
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
    };
    expect(parseSettings(text({ branch: "trunk", parts: [part] }))).toEqual({
      repository: "example/project",
      branch: "trunk",
      parts: [part],
    });
  });

  it("reads workbench's own", () => {
    const own = readFileSync(resolve(import.meta.dirname, "../../release-parts.json"), "utf8");
    expect(parseSettings(own).parts.map((part) => part.folder)).toEqual([
      "presets",
      "checks",
      "release",
      "plugin",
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
