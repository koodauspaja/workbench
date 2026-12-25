/**
 * Finding git at an absolute path, never through `PATH`.
 *
 * decisions/020-commit-subject-check.md
 */

import { describe, expect, it } from "vitest";
import { GIT_CANDIDATES, gitPath } from "../../lib/executable.ts";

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
