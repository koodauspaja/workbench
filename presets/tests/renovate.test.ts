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
  customManagers?: {
    managerFilePatterns?: string[];
    matchStrings?: string[];
    depNameTemplate?: string;
    extractVersionTemplate?: string;
  }[];
  packageRules?: {
    matchManagers?: string[];
    matchPackageNames?: string[];
    matchUpdateTypes?: string[];
    allowedVersions?: string;
    dependencyDashboardApproval?: boolean;
    minimumReleaseAge?: string | null;
    versioning?: string;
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

  // decisions/025-releases.md
  it("finds the plugin's release tag in a project's .claude/settings.json", () => {
    const manager = preset.customManagers?.find(
      (custom) => custom.depNameTemplate === "koodauspaja/workbench"
    );
    const settings = JSON.stringify(
      {
        extraKnownMarketplaces: {
          koodauspaja: {
            source: { source: "github", repo: "koodauspaja/workbench", ref: "workbench--v0.3.1" },
          },
        },
      },
      null,
      2
    );
    const file = String(manager?.managerFilePatterns?.[0]).slice(1, -1);
    expect(new RegExp(file).test(".claude/settings.json")).toBe(true);
    expect(new RegExp(file).test(".claude/settings.local.json")).toBe(false);
    const found = new RegExp(String(manager?.matchStrings?.[0])).exec(settings);
    expect(found?.groups?.currentValue).toBe("0.3.1");
    const version = new RegExp(String(manager?.extractVersionTemplate)).exec("workbench--v0.4.0");
    expect(version?.groups?.version).toBe("0.4.0");
  });

  // decisions/025-releases.md
  it.each([
    ["presets--v0.1.0", true],
    ["presets--v12.3.40", true],
    ["workbench--v0.1.0", false],
    ["checks--v1.0.0", false],
    ["presets--v0.1", false],
  ])("reads %s as a version of the preset: %s", (tag, read) => {
    const versioning = rules.find((rule) =>
      rule.matchManagers?.includes("renovate-config")
    )?.versioning;
    expect(versioning).toMatch(/^regex:/);
    expect(new RegExp(String(versioning).slice("regex:".length)).test(tag)).toBe(read);
  });

  // decisions/081-shared-ci.md
  it.each([
    ["ci--v0.1.0", true],
    ["ci--v12.3.40", true],
    ["workbench--v0.1.0", false],
    ["presets--v1.0.0", false],
    ["ci--v0.1", false],
  ])("reads %s as a version of the shared CI a project calls: %s", (tag, read) => {
    const versioning = rules.find(
      (rule) =>
        rule.matchManagers?.includes("github-actions") &&
        rule.matchPackageNames?.includes("koodauspaja/workbench")
    )?.versioning;
    expect(versioning).toMatch(/^regex:/);
    expect(new RegExp(String(versioning).slice("regex:".length)).test(tag)).toBe(read);
  });

  // decisions/081-shared-ci.md
  it("proposes a new shared CI at once, whichever name Renovate gives the workflow", () => {
    const held = rules.findIndex(
      (rule) => rule.matchManagers?.includes("github-actions") && rule.dependencyDashboardApproval
    );
    const ci = rules.findIndex(
      (rule) =>
        rule.matchManagers?.includes("github-actions") &&
        rule.matchPackageNames?.includes("koodauspaja/workbench")
    );
    expect(rules[ci]?.dependencyDashboardApproval).toBe(false);
    expect(rules[ci]?.minimumReleaseAge).toBeNull();
    expect(rules[ci]?.matchPackageNames).toEqual([
      "koodauspaja/workbench",
      "koodauspaja/workbench/**",
    ]);
    // A later rule wins, so the exception comes after the hold.
    expect(ci).toBeGreaterThan(held);
  });

  // decisions/025-releases.md
  // decisions/027-release-tool.md
  it("proposes workbench's own releases without the 14-day wait", () => {
    expect(rules).toContainEqual(
      expect.objectContaining({
        matchPackageNames: [
          "@koodauspaja/presets",
          "@koodauspaja/checks",
          "@koodauspaja/release",
          "koodauspaja/workbench",
        ],
        minimumReleaseAge: null,
      })
    );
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
