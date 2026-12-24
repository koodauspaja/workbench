/**
 * Proves the shared Renovate preset holds what its record promises, and that
 * workbench's own configuration extends it with `@types/node` held to the Node
 * line `.nvmrc` names.
 *
 * decisions/022-renovate.md
 */

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");

/**
 * The parts of a Renovate configuration these tests read.
 *
 * decisions/022-renovate.md
 */
interface RenovateConfig {
  extends?: string[];
  minimumReleaseAge?: string;
  minimumReleaseAgeBehaviour?: string;
  packageRules?: {
    matchManagers?: string[];
    matchPackageNames?: string[];
    matchUpdateTypes?: string[];
    allowedVersions?: string;
    dependencyDashboardApproval?: boolean;
  }[];
}

/**
 * Reads a JSON file from the repository's root.
 *
 * decisions/022-renovate.md
 */
function read(path: string): RenovateConfig {
  return JSON.parse(readFileSync(join(root, path), "utf8")) as RenovateConfig;
}

const preset = read("presets/renovate-base.json");
const rules = preset.packageRules ?? [];

describe("renovate-base.json", () => {
  it("holds a release until it is 14 days old, and one with no timestamp", () => {
    expect(preset).toMatchObject({
      minimumReleaseAge: "14 days",
      minimumReleaseAgeBehaviour: "timestamp-required",
    });
  });

  it("holds every GitHub Actions update, and a Node major, for approval", () => {
    const held = rules.filter((rule) => rule.dependencyDashboardApproval === true);
    expect(held).toContainEqual(expect.objectContaining({ matchManagers: ["github-actions"] }));
    expect(held).toContainEqual(
      expect.objectContaining({ matchManagers: ["nvm"], matchUpdateTypes: ["major"] })
    );
  });

  it.each([
    ["26.13.1", true],
    ["28.0.0", true],
    ["100.1.0", true],
    ["25.9.0", false],
    ["27.0.0", false],
    ["101.0.0", false],
  ])("proposes Node %s for .nvmrc: %s", (version, proposed) => {
    const pattern = rules.find(
      (rule) => rule.matchManagers?.includes("nvm") && rule.allowedVersions
    )?.allowedVersions;
    expect(pattern).toMatch(/^\/.*\/$/);
    expect(new RegExp(String(pattern).slice(1, -1)).test(version)).toBe(proposed);
  });
});

describe("workbench's renovate.json", () => {
  const config = read("renovate.json");

  it("extends the shared preset, and the file it names exists", () => {
    const reference = "local>koodauspaja/workbench//presets/renovate-base";
    expect(config.extends).toContain(reference);
    expect(existsSync(join(root, `${reference.split("//")[1]}.json`))).toBe(true);
  });

  it("holds @types/node below the Node line after the one .nvmrc names", () => {
    const line = Number(readFileSync(join(root, ".nvmrc"), "utf8").trim());
    const hold = config.packageRules?.find((rule) =>
      rule.matchPackageNames?.includes("@types/node")
    );
    expect(hold?.allowedVersions).toBe(`<${line + 1}`);
  });
});
