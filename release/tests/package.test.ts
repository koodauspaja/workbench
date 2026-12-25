/**
 * The published release tool: each command is a built file that runs as
 * installed, with no dependency at all, so a job holding a token fetches it
 * alone; its README, changelog and keywords are published.
 *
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
 * decisions/027-release-tool.md
 */
const root = resolve(import.meta.dirname, "../..");

/**
 * A JSON file under workbench's root, parsed.
 *
 * decisions/027-release-tool.md
 */
const read = (path: string) => JSON.parse(readFileSync(join(root, path), "utf8"));

/**
 * The release tool's manifest.
 *
 * decisions/027-release-tool.md
 */
const release = read("release/package.json");

describe("release/package.json", () => {
  it("names each command with the prefix, built from its entry file", () => {
    expect(Object.keys(release.bin).sort()).toEqual([
      "koodauspaja-next-version",
      "koodauspaja-release",
      "koodauspaja-release-pr",
    ]);
    for (const [command, built] of Object.entries<string>(release.bin)) {
      const entry = built.replace(/^dist\/release\/(.+)\.js$/, "$1");
      expect(command).toBe(`koodauspaja-${entry}`);
      const source = readFileSync(join(root, "release", `${entry}.ts`), "utf8");
      expect(source.startsWith("#!/usr/bin/env node\n")).toBe(true);
      expect(source).toContain("runWhenMain(import.meta.main, startCommand);");
    }
  });

  it("depends on nothing, and publishes its build, README and changelog, publicly, for workbench's Node", () => {
    expect(release.dependencies).toBeUndefined();
    expect(release.files).toEqual(["dist", "README.md", "CHANGELOG.md"]);
    expect(existsSync(join(root, "release/README.md"))).toBe(true);
    expect(release.keywords.length).toBeGreaterThan(0);
    for (const keyword of release.keywords) expect(keyword).toMatch(/^[a-z0-9-]+$/);
    expect(release.publishConfig).toEqual({ access: "public" });
    expect(release.engines).toEqual({ node: read("package.json").engines.node });
    expect(release.repository.directory).toBe("release");
  });

  it("is listed in workbench's release settings", () => {
    expect(
      read("release-parts.json").parts.map((part: { folder: string }) => part.folder)
    ).toContain("release");
  });
});

describe("the built package, alone", () => {
  let folder = "";

  /** Runs a built file with Node in a folder with no `node_modules` above it. */
  const node = (file: string, ...args: string[]) =>
    spawnSync(process.execPath, [join(folder, file), ...args], { cwd: folder, encoding: "utf8" });

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "release-package-"));
    const tsc = join(root, "node_modules/.bin/tsc");
    const built = spawnSync(
      tsc,
      ["-p", "release/tsconfig.build.json", "--outDir", join(folder, "dist")],
      {
        cwd: root,
        encoding: "utf8",
      }
    );
    expect(built.stdout + built.stderr).toBe("");
    mkdirSync(join(folder, "bin"));
    symlinkSync(join(folder, "dist/release/release.js"), join(folder, "bin/koodauspaja-release"));
  }, 60_000);

  afterAll(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("starts each command without any dependency, through a command's link too", () => {
    for (const [file, usage] of [
      ["dist/release/next-version.js", "Usage: koodauspaja-next-version"],
      ["dist/release/release-pr.js", "Usage: koodauspaja-release-pr"],
      ["dist/release/release.js", "Usage: koodauspaja-release"],
      ["bin/koodauspaja-release", "Usage: koodauspaja-release"],
    ] as const) {
      const run = node(file, "--bogus");
      expect(run.status).toBe(1);
      expect(run.stderr.startsWith(usage)).toBe(true);
    }
  });
});
