/**
 * The published presets: every file the manifest publishes exists, the README,
 * the changelog and the shared rules among them, the package names keywords
 * for npm's search, and workbench pulls the rules in rather than copying them.
 *
 * decisions/037-package-readmes.md
 * decisions/027-release-tool.md
 * decisions/080-shared-rules.md
 */

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The presets' folder.
 *
 * decisions/037-package-readmes.md
 */
const folder = resolve(import.meta.dirname, "..");

/**
 * The presets' manifest.
 *
 * decisions/037-package-readmes.md
 */
const manifest = JSON.parse(readFileSync(join(folder, "package.json"), "utf8"));

describe("presets/package.json", () => {
  it("publishes its README and changelog, and only files that exist", () => {
    expect(manifest.files).toContain("README.md");
    expect(manifest.files).toContain("CHANGELOG.md");
    for (const file of manifest.files) expect(existsSync(join(folder, file)), file).toBe(true);
  });

  it("publishes the rules every project shares, for a project's CLAUDE.md to pull in", () => {
    expect(manifest.files).toContain("shared-rules.md");
    expect(manifest.exports["./shared-rules.md"]).toBe("./shared-rules.md");
    const rules = readFileSync(join(folder, "shared-rules.md"), "utf8");
    expect(rules.startsWith("# Rules every project shares\n")).toBe(true);
    expect(rules).toContain("Three points belong to a human");
    expect(rules).toContain("A human is a person with write access to the repository");
  });

  it("is where workbench's own CLAUDE.md takes the rules from, holding no copy", () => {
    const claude = readFileSync(join(folder, "..", "CLAUDE.md"), "utf8");
    expect(claude).toContain("\n@presets/shared-rules.md\n");
    const rules = readFileSync(join(folder, "shared-rules.md"), "utf8");
    const openings = [...rules.matchAll(/^- \*\*(.+?)\*\*/gm)].map((match) => match[1]);
    expect(openings.length).toBeGreaterThan(10);
    for (const opening of openings) expect(claude, opening).not.toContain(opening);
  });

  it("names keywords for npm's search", () => {
    expect(manifest.keywords.length).toBeGreaterThan(0);
    for (const keyword of manifest.keywords) expect(keyword).toMatch(/^[a-z0-9-]+$/);
  });
});
