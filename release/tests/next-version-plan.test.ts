/**
 * A part's plan from what git holds for it, and the report a person reads.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { describe, expect, it } from "vitest";
import type { Commit } from "../changelog-plan.ts";
import {
  type PartPlan,
  type PartState,
  parseManifest,
  planPart,
  releasedVersions,
  report,
  tagPrefixOf,
} from "../next-version-plan.ts";
import type { PartSettings } from "../settings.ts";
import { parseVersion, type Version } from "../version.ts";

/**
 * A part with the defaults, in `app`.
 *
 * decisions/027-release-tool.md
 */
const part: PartSettings = {
  folder: "app",
  manifest: "app/package.json",
  paths: ["app"],
  exclude: [],
  tagPrefix: null,
  changelog: "app/CHANGELOG.md",
  versionFrom: "manifest",
  firstVersion: "0.1.0",
};

/**
 * Commits with these subjects.
 *
 * decisions/027-release-tool.md
 */
const commits = (...subjects: string[]): Commit[] =>
  subjects.map((subject) => ({ subject, body: "" }));

/**
 * A state for the part at `version`, having released `released`.
 *
 * decisions/027-release-tool.md
 */
function state(version: string, released: string[], more: Partial<PartState> = {}): PartState {
  return {
    part,
    manifest: { name: "@example/app", version, npm: true },
    released: released.map((text) => parseVersion(text) as Version),
    sinceLatest: [],
    sinceStable: [],
    ...more,
  };
}

/**
 * What the tests plan with.
 *
 * decisions/027-release-tool.md
 */
const options = { pre: null, date: "2026-12-25", repository: "example/project" };

describe("parseManifest for a version in tags", () => {
  it("reads only the name, never published", () => {
    expect(parseManifest("package.json", '{"name":"app","private":true}', true)).toEqual({
      name: "app",
      version: "0.0.0",
      npm: false,
    });
  });
});

describe("parseManifest", () => {
  it("reads the name and version, and whether npm publishes it", () => {
    expect(parseManifest("app/package.json", '{"name":"@example/app","version":"1.0.0"}')).toEqual({
      name: "@example/app",
      version: "1.0.0",
      npm: true,
    });
    expect(
      parseManifest("app/package.json", '{"name":"app","version":"1.0.0","private":true}').npm
    ).toBe(false);
    expect(parseManifest("p/plugin.json", '{"name":"workbench","version":"1.0.0"}').npm).toBe(
      false
    );
  });

  it.each([
    ["not JSON", "{", "a/package.json is not JSON"],
    ["null", "null", "names no package"],
    ["no name", '{"version":"1.0.0"}', "names no package"],
    ["a bad name", '{"name":"A B","version":"1.0.0"}', "names no package"],
    ["no version", '{"name":"a"}', "holds no version"],
    ["a bad version", '{"name":"a","version":"1.0"}', "holds no version"],
    ["build metadata", '{"name":"a","version":"1.0.0+b"}', "has no build metadata"],
  ])("refuses %s", (_case, text, message) => {
    expect(() => parseManifest("a/package.json", text)).toThrow(message);
  });
});

describe("tags", () => {
  it("makes a tag from the name without its scope, or the part's prefix", () => {
    const manifest = { name: "@example/app", version: "1.0.0", npm: true };
    expect(tagPrefixOf(part, manifest)).toBe("app--v");
    expect(tagPrefixOf({ ...part, tagPrefix: "v" }, manifest)).toBe("v");
  });

  it("reads the part's versions from its tags, oldest first, skipping anything else", () => {
    const tags = [
      "app--v0.2.0",
      "app--v0.10.0",
      "other--v9.0.0",
      "app--v0.2.0-rc.1",
      "app--vnext",
      "app--v0.1.0",
      "app--v0.3.0+build",
    ];
    expect(
      releasedVersions(tags, "app--v").map((version) =>
        version.pre.length > 0 ? `${version.minor}-pre` : `${version.minor}`
      )
    ).toEqual(["1", "2-pre", "2", "10"]);
  });
});

describe("planPart", () => {
  it("plans nothing without a manifest", () => {
    expect(planPart({ ...state("1.0.0", []), manifest: null }, options)).toEqual({
      status: "no-manifest",
      part,
    });
  });

  it("stops at a manifest version not yet released", () => {
    expect(planPart(state("0.2.0", ["0.1.0"]), options).status).toBe("unfinished");
  });

  it("finds nothing to release without a commit since the latest release", () => {
    expect(planPart(state("0.1.0", ["0.1.0"]), options)).toMatchObject({
      status: "unchanged",
      released: "0.1.0",
    });
  });

  it("plans a part's first release from its placeholder at 0.1.0", () => {
    const plan = planPart(
      state("0.0.0", [], {
        sinceLatest: commits("feat: start (#1)"),
        sinceStable: commits("feat: start (#1)"),
      }),
      options
    );
    expect(plan).toMatchObject({
      status: "release",
      released: null,
      earlier: [],
      next: "0.1.0",
      tag: "app--v0.1.0",
    });
  });

  it("plans the next release with its entry", () => {
    const listed = commits("feat: add (#2)");
    const plan = planPart(
      state("0.1.0", ["0.1.0"], { sinceLatest: listed, sinceStable: listed }),
      options
    );
    expect(plan).toMatchObject({
      status: "release",
      released: "0.1.0",
      earlier: ["0.1.0"],
      next: "0.2.0",
      reasons: ["1 feature(s)", "minor from 0.1.0"],
    });
    expect((plan as Extract<PartPlan, { status: "release" }>).entry).toContain(
      "## 0.2.0 (2026-12-25)"
    );
  });

  it("lists a pre-release's commits since the latest release, its version from the latest stable one", () => {
    const plan = planPart(
      state("0.2.0-rc.1", ["0.1.0", "0.2.0-rc.1"], {
        sinceStable: commits("feat: add (#2)", "fix: mend (#3)"),
        sinceLatest: commits("fix: mend (#3)"),
      }),
      { ...options, pre: "rc" }
    );
    expect(plan).toMatchObject({ status: "release", next: "0.2.0-rc.2", released: "0.2.0-rc.1" });
    expect(
      (plan as Extract<PartPlan, { status: "release" }>).changes.map((change) => change.pull)
    ).toEqual([3]);
  });

  it("follows a pre-release with its release, listing everything since the latest stable one", () => {
    const plan = planPart(
      state("0.2.0-rc.1", ["0.1.0", "0.2.0-rc.1"], {
        sinceStable: commits("feat: add (#2)"),
        sinceLatest: [],
      }),
      options
    );
    expect(plan).toMatchObject({ status: "release", next: "0.2.0" });
    expect((plan as Extract<PartPlan, { status: "release" }>).changes).toHaveLength(1);
  });
});

describe("report", () => {
  it("says each part's next version and why, its changes, or why it has none", () => {
    const listed = commits("feat: add (#2)", "chore: tidy");
    const plans = [
      planPart(state("0.1.0", ["0.1.0"], { sinceLatest: listed, sinceStable: listed }), options),
      planPart(state("0.0.0", [], { sinceLatest: listed, sinceStable: listed }), options),
      planPart(state("0.1.0", ["0.1.0"]), options),
      planPart(state("0.2.0", ["0.1.0"]), options),
      planPart({ ...state("1.0.0", []), manifest: null }, options),
    ];
    expect(report(plans)).toEqual([
      "@example/app: 0.1.0 -> 0.2.0",
      "  1 feature(s); minor from 0.1.0",
      "  feature: Add (#2)",
      "  other: Tidy",
      "@example/app: never released -> 0.1.0",
      "  the first release is 0.1.0",
      "  feature: Add (#2)",
      "  other: Tidy",
      "@example/app: nothing to release since 0.1.0",
      "@example/app: 0.2.0 is in its manifest but not released yet; finish that release first",
      "app: no manifest at app/package.json yet",
    ]);
  });
});
