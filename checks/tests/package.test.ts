/**
 * The published package: each command is a built check that runs as installed,
 * its dependencies are the ones workbench runs it with, and the checks that
 * need none run from the package alone; its README and keywords are published.
 *
 * decisions/033-publish-checks.md
 * decisions/037-package-readmes.md
 * decisions/027-release-tool.md
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

/**
 * Workbench's root folder.
 *
 * decisions/033-publish-checks.md
 */
const root = resolve(import.meta.dirname, "../..");

/**
 * A JSON file under workbench's root, parsed.
 *
 * decisions/033-publish-checks.md
 */
const read = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

/**
 * The checks package's manifest.
 *
 * decisions/033-publish-checks.md
 */
const checks = read("checks/package.json");

/**
 * Workbench's own manifest, whose dependencies and Node the package's follow.
 *
 * decisions/033-publish-checks.md
 */
const workbench = read("package.json");

describe("checks/package.json", () => {
  it("names each command after its check, with the prefix, built from its source", () => {
    for (const [command, built] of Object.entries<string>(checks.bin)) {
      const check = built.replace(/^dist\/checks\/(.+)\.js$/, "$1");
      expect(command).toBe(`koodauspaja-${check}`);
      const source = readFileSync(join(root, "checks", `${check}.ts`), "utf8");
      expect(source.startsWith("#!/usr/bin/env node\n")).toBe(true);
      expect(source).toContain("runWhenMain(import.meta.main,");
    }
  });

  it("depends on exactly what workbench runs the checks with", () => {
    expect(checks.dependencies).toEqual(workbench.dependencies);
  });

  it("publishes the build, the README and the changelog, publicly, for workbench's Node", () => {
    expect(checks.files).toEqual(["dist", "README.md", "CHANGELOG.md"]);
    expect(existsSync(join(root, "checks/README.md"))).toBe(true);
    expect(checks.keywords.length).toBeGreaterThan(0);
    for (const keyword of checks.keywords) expect(keyword).toMatch(/^[a-z0-9-]+$/);
    expect(checks.publishConfig).toEqual({ access: "public" });
    expect(checks.engines).toEqual({ node: workbench.engines.node });
  });
});

describe("the built package, alone", () => {
  let folder = "";

  /** Runs a built file with Node in a folder with no `node_modules` above it. */
  const node = (file: string, ...args: string[]) =>
    spawnSync(process.execPath, [join(folder, file), ...args], { cwd: folder, encoding: "utf8" });

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "checks-package-"));
    const tsc = join(root, "node_modules/.bin/tsc");
    const built = spawnSync(
      tsc,
      ["-p", "checks/tsconfig.build.json", "--outDir", join(folder, "dist")],
      {
        cwd: root,
        encoding: "utf8",
      }
    );
    expect(built.stdout + built.stderr).toBe("");
    mkdirSync(join(folder, "bin"));
    symlinkSync(
      join(folder, "dist/checks/sonar-gate.js"),
      join(folder, "bin/koodauspaja-sonar-gate")
    );
  }, 60_000);

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("runs the Sonar gate without its dependencies, through a command's link too", () => {
    for (const file of ["dist/checks/sonar-gate.js", "bin/koodauspaja-sonar-gate"]) {
      const run = node(file);
      expect(run.status).toBe(1);
      expect(run.stderr).toBe(
        "Usage: koodauspaja-sonar-gate <pull request number | branch [commit]>\n"
      );
    }
  });

  it("runs the commit subject check without its dependencies", () => {
    const run = node(
      "dist/checks/commit-subject.js",
      "--subject",
      "feat: check that a box says why"
    );
    expect([run.status, run.stderr]).toEqual([0, ""]);
  });

  it("needs its dependencies for the issue-box check, which reads Markdown", () => {
    const run = node("dist/checks/issue-boxes.js");
    expect(run.status).toBe(1);
    expect(run.stderr).toContain("ERR_MODULE_NOT_FOUND");
  });
});
