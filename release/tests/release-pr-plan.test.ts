/**
 * The release pull request's contents: the manifest's new version, and its
 * branch, title and body.
 *
 * decisions/027-release-tool.md
 */

import { describe, expect, it } from "vitest";
import { changeOf } from "../changelog-plan.ts";
import type { PartPlan } from "../next-version-plan.ts";
import {
  branchName,
  type Release,
  releaseBody,
  releaseTitle,
  shortName,
  staleness,
  unfinished,
  withVersion,
} from "../release-pr-plan.ts";
import type { PartSettings } from "../settings.ts";

/**
 * A part in `folder`, with the defaults.
 *
 * decisions/027-release-tool.md
 */
const part = (folder: string): PartSettings => ({
  folder,
  manifest: `${folder}/package.json`,
  changelog: `${folder}/CHANGELOG.md`,
  paths: [folder],
  exclude: [],
  versionFrom: "manifest",
  firstVersion: "0.1.0",
  tagPrefix: null,
});

/**
 * A planned release of `name` from `released` to `next`.
 *
 * decisions/027-release-tool.md
 */
function release(name: string, released: string | null, next: string): Release {
  return {
    status: "release",
    part: part(name.replace(/^@[^/]+\//, "")),
    manifest: { name, version: released ?? "0.0.0", npm: true },
    released,
    earlier: released === null ? [] : [released],
    next,
    tag: `${name}--v${next}`,
    reasons: ["1 feature(s)", `minor from ${released}`],
    changes: [changeOf({ subject: "feat: add (#2)", body: "" })],
    entry: `## ${next} (2026-12-25)\n\n### Features\n\n- Add ([#2](https://github.com/example/project/pull/2))\n`,
  };
}

describe("withVersion", () => {
  it("changes the top-level version and keeps every other byte", () => {
    const text = '{\n  "name": "a",\n  "version" : "0.1.0",\n  "engines": { "node": ">=26" }\n}\n';
    expect(withVersion(text, "0.1.0", "0.2.0")).toBe(text.replace('"0.1.0"', '"0.2.0"'));
  });

  it("passes over a nested version that comes first", () => {
    const text = '{"config": {"version": "0.1.0"}, "version": "0.1.0"}';
    expect(withVersion(text, "0.1.0", "0.2.0")).toBe(
      '{"config": {"version": "0.1.0"}, "version": "0.2.0"}'
    );
  });

  it("refuses a manifest without that version at its top", () => {
    expect(() =>
      withVersion('{"config": {"version": "0.1.0"}, "version": "0.3.0"}', "0.1.0", "0.2.0")
    ).toThrow("no top-level version 0.1.0 to change");
  });
});

describe("the pull request", () => {
  const one = [release("@example/app", "0.1.0", "0.2.0")];
  const three = [...one, release("lib", "1.0.0", "1.0.1"), release("@example/cli", null, "0.1.0")];

  it("names one branch per branch released from, and the title after each part and version", () => {
    expect(shortName(one[0] as Release)).toBe("app");
    expect(branchName("main")).toBe("release/main");
    expect(releaseTitle(one)).toBe("chore: release app 0.2.0");
    expect(releaseTitle(three)).toBe("chore: release app 0.2.0, lib 1.0.1 and cli 0.1.0");
  });

  it("says what merging does, then each part's version, why, and its entry", () => {
    const body = releaseBody([one[0] as Release, three[2] as Release]);
    expect(body).toContain("Merging this pull request releases each part below");
    expect(releaseBody([one[0] as Release], true)).toContain(
      "Merging this pull request into the release branch releases each part below: tags it"
    );
    expect(body).toContain("A release pull request has no issue");
    expect(body).toContain(
      "## @example/app 0.1.0 → 0.2.0\n\nWhy this version: 1 feature(s); minor from 0.1.0."
    );
    expect(body).toContain("## @example/cli (first release) → 0.1.0");
    expect(body).toContain(
      "#### Features\n\n- Add ([#2](https://github.com/example/project/pull/2))"
    );
    expect(body).not.toContain("Closes");
  });

  it("names the parts whose manifest version is not yet released", () => {
    const plans: PartPlan[] = [
      {
        status: "unfinished",
        part: part("app"),
        manifest: { name: "@example/app", version: "0.2.0", npm: true },
      },
      { status: "no-manifest", part: part("lib") },
      ...one,
    ];
    expect(unfinished(plans)).toEqual(["@example/app 0.2.0"]);
  });
});

describe("staleness", () => {
  const plan = release("@example/app", "0.1.0", "0.2.0");
  const entry = "# Changelog\n\n## 0.2.0 (2026-12-25)\n\nAdded by hand: #2 and more.\n";
  const unchanged: PartPlan = {
    status: "unchanged",
    part: part("lib"),
    manifest: { name: "lib", version: "1.0.0", npm: true },
    released: "1.0.0",
  };

  it("finds nothing wrong with a release as planned, its entry's wording edited", () => {
    const proposed = (given: PartPlan) =>
      given === plan
        ? { version: "0.2.0", changelog: entry }
        : { version: "1.0.0", changelog: null };
    expect(
      staleness([plan, unchanged, { status: "no-manifest", part: part("x") }], proposed)
    ).toEqual([]);
  });

  it("names a version other than the plan's", () => {
    expect(staleness([plan], () => ({ version: "0.1.1", changelog: entry }))).toEqual([
      "@example/app: 0.1.1 where its commits give 0.2.0",
    ]);
  });

  it("names an entry missing, or missing a pull request merged since", () => {
    expect(staleness([plan], () => ({ version: "0.2.0", changelog: null }))).toEqual([
      "@example/app: no changelog entry for 0.2.0",
    ]);
    const stale: Release = {
      ...plan,
      changes: [
        ...plan.changes,
        { kind: "fix", description: "Mend", pull: 21, issues: [] },
        { kind: "other", description: "Tidy", pull: null, issues: [] },
      ],
    };
    expect(
      staleness([stale], () => ({ version: "0.2.0", changelog: entry.replace("#2 ", "#20 ") }))
    ).toEqual(["@example/app 0.2.0: its changelog entry lacks #2, #21"]);
  });

  it("names a version raised with nothing to release, and a release not finished", () => {
    expect(staleness([unchanged], () => ({ version: "1.0.1", changelog: null }))).toEqual([
      "lib: 1.0.1 where nothing changed since 1.0.0",
    ]);
    expect(staleness([unchanged], () => ({ version: null, changelog: null }))).toEqual([
      "lib: no version where nothing changed since 1.0.0",
    ]);
    const waiting: PartPlan = {
      status: "unfinished",
      part: part("app"),
      manifest: { name: "@example/app", version: "0.2.0", npm: true },
    };
    expect(staleness([waiting], () => ({ version: null, changelog: null }))).toEqual([
      "@example/app 0.2.0 is not released yet",
    ]);
  });
});
