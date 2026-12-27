/**
 * Finding git, GitHub's CLI and npm at absolute paths, never through `PATH`.
 *
 * decisions/020-commit-subject-check.md
 * decisions/027-release-tool.md
 */

import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  executablePath,
  GH_CANDIDATES,
  GIT_CANDIDATES,
  ghPath,
  gitPath,
  NPM_CANDIDATES,
  npmPath,
} from "../executable.ts";

describe("gitPath", () => {
  it("takes GIT_EXECUTABLE when it is absolute and runnable", () => {
    expect(gitPath({ GIT_EXECUTABLE: "/opt/git/bin/git" }, [], () => true)).toBe(
      "/opt/git/bin/git"
    );
  });

  it.each([
    ["relative", "git"],
    ["not runnable", "/nowhere/git"],
  ])("refuses a GIT_EXECUTABLE that is %s, without falling back", (_case, named) => {
    const runnable = (path: string) => path !== "/nowhere/git" && path !== "git";
    expect(gitPath({ GIT_EXECUTABLE: named }, ["/usr/bin/git"], runnable)).toBeNull();
  });

  it("takes the first runnable candidate when GIT_EXECUTABLE is unset or empty", () => {
    const runnable = (path: string) => path === "/usr/local/bin/git";
    expect(gitPath({}, GIT_CANDIDATES, runnable)).toBe("/usr/local/bin/git");
    expect(gitPath({ GIT_EXECUTABLE: "" }, GIT_CANDIDATES, runnable)).toBe("/usr/local/bin/git");
  });

  it("answers null when no candidate is runnable", () => {
    expect(gitPath({}, ["/a", "/b"], () => false)).toBeNull();
  });

  it("finds this machine's git with the real check", () => {
    expect(GIT_CANDIDATES).toContain(gitPath({}));
  });

  it("finds nothing at a path that does not exist", () => {
    expect(gitPath({}, ["/no/such/git"])).toBeNull();
  });
});

describe("executablePath, ghPath and npmPath", () => {
  it("takes the named variable, else the first runnable candidate", () => {
    expect(executablePath("X_EXECUTABLE", ["/a"], { X_EXECUTABLE: "/b" }, () => true)).toBe("/b");
    expect(executablePath("X_EXECUTABLE", ["/a"], {}, () => true)).toBe("/a");
    expect(executablePath("X_EXECUTABLE", ["/a"], { X_EXECUTABLE: "b" }, () => true)).toBeNull();
  });

  it("looks for GitHub's CLI in its installed places, or where GH_EXECUTABLE says", () => {
    expect(GH_CANDIDATES).toContain("/usr/bin/gh");
    expect(ghPath({ GH_EXECUTABLE: process.execPath })).toBe(process.execPath);
    expect(ghPath({ GH_EXECUTABLE: "/no/such/gh" })).toBeNull();
    const found = ghPath({});
    expect(found === null || GH_CANDIDATES.includes(found as (typeof GH_CANDIDATES)[number])).toBe(
      true
    );
  });

  it("finds the npm beside this Node, or where NPM_EXECUTABLE says", () => {
    expect(NPM_CANDIDATES).toEqual([join(dirname(process.execPath), "npm")]);
    expect(npmPath({})).toBe(NPM_CANDIDATES[0]);
    expect(npmPath({ NPM_EXECUTABLE: "/no/such/npm" })).toBeNull();
  });
});
