/**
 * The published presets: every file the manifest publishes exists, the README
 * and the changelog among them, and the package names keywords for npm's
 * search.
 *
 * decisions/037-package-readmes.md
 * decisions/027-release-tool.md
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

  it("names keywords for npm's search", () => {
    expect(manifest.keywords.length).toBeGreaterThan(0);
    for (const keyword of manifest.keywords) expect(keyword).toMatch(/^[a-z0-9-]+$/);
  });
});
