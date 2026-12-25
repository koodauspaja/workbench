/**
 * Workbench's own releases, made by hand before the tool: the rules give each
 * the version its tag has, from the subjects of the commits it held, as
 * `git log` gave them for the part's paths.
 *
 * decisions/027-release-tool.md
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { changeOf, nextVersion } from "../changelog-plan.ts";
import { parseVersion } from "../version.ts";

/**
 * Each release: its part, the version before it, its own, and its commits'
 * subjects, oldest first.
 *
 * decisions/027-release-tool.md
 */
const releases = JSON.parse(
  readFileSync(resolve(import.meta.dirname, "fixtures/workbench-releases.json"), "utf8")
) as { part: string; previous: string | null; version: string; subjects: string[] }[];

it.each(releases.map((release) => [`${release.part} ${release.version}`, release] as const))(
  "gives %s",
  (_name, release) => {
    const previous = release.previous === null ? null : parseVersion(release.previous);
    const changes = release.subjects.map((subject) => changeOf({ subject, body: "" }));
    expect(release.subjects.length).toBeGreaterThan(0);
    expect(nextVersion(previous, changes).version).toBe(release.version);
  }
);
