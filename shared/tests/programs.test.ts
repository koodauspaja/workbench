/**
 * The programs the release commands run by default, and today's date.
 *
 * decisions/027-release-tool.md
 */

import { mkdtempSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runGh, runGit, runNpm, today } from "../programs.ts";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the programs", () => {
  it("runs git, with input and environment", () => {
    expect(runGit(["--version"]).stdout).toMatch(/^git version/);
    const hashed = runGit(["hash-object", "--stdin"], "x", { GIT_TRACE: "0" });
    expect(hashed.stdout.trim()).toMatch(/^[0-9a-f]{40}$/);
  });

  it("runs npm beside node", () => {
    expect(runNpm(["--version"]).stdout).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("runs npm outside the checkout, with no GitHub token", () => {
    vi.stubEnv("NPM_EXECUTABLE", process.execPath);
    vi.stubEnv("GH_TOKEN", "secret");
    vi.stubEnv("GITHUB_TOKEN", "secret");
    const script = "console.log(process.cwd(), process.env.GH_TOKEN, process.env.GITHUB_TOKEN)";
    const printed = runNpm(["-e", script]);
    expect(printed.stdout.trim()).toBe(`${realpathSync(tmpdir())} undefined undefined`);
  });

  it("runs npm in a folder the caller names", () => {
    vi.stubEnv("NPM_EXECUTABLE", process.execPath);
    const folder = realpathSync(mkdtempSync(join(tmpdir(), "programs-")));
    expect(runNpm(["-e", "console.log(process.cwd())"], folder).stdout.trim()).toBe(folder);
    rmSync(folder, { recursive: true });
  });

  it("says when a program is not found", () => {
    vi.stubEnv("GIT_EXECUTABLE", "/no/such/git");
    vi.stubEnv("GH_EXECUTABLE", "/no/such/gh");
    vi.stubEnv("NPM_EXECUTABLE", "/no/such/npm");
    expect(runGit(["--version"])).toEqual({ ok: false, stdout: "", stderr: "git not found" });
    expect(runGh(["--version"], "x").stderr).toBe("GitHub's CLI, gh, not found");
    expect(runNpm(["--version"]).stderr).toBe("npm, beside node, not found");
  });

  it("runs GitHub's CLI where it is named", () => {
    vi.stubEnv("GH_EXECUTABLE", process.execPath);
    expect(runGh(["-e", "process.stdin.pipe(process.stdout)"], "piped").stdout).toBe("piped");
    expect(runGh(["--version"]).ok).toBe(true);
  });

  it("reads today's date as YYYY-MM-DD", () => {
    expect(today()).toBe(new Date().toISOString().slice(0, 10));
  });
});
