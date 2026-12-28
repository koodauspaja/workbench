/**
 * What releasing a part still takes: a case for each state a release can be
 * found in, a half-done one, an older version and a pre-release among them.
 *
 * decisions/027-release-tool.md
 */

import { describe, expect, it } from "vitest";
import { decide, type ReleaseState, tagOf } from "../release-plan.ts";
import type { PartSettings } from "../settings.ts";
import { parseVersion, type Version } from "../version.ts";

/**
 * A part in `app`, with the defaults.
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
 * The commit being released.
 *
 * decisions/027-release-tool.md
 */
const COMMIT = "a".repeat(40);

/**
 * The state of `app` at `version`, published to npm, nothing done yet.
 *
 * decisions/027-release-tool.md
 */
function state(version: string, more: Partial<ReleaseState> = {}): ReleaseState {
  return {
    part,
    manifest: { name: "@example/app", version, npm: true },
    released: [],
    commit: COMMIT,
    tagged: null,
    setBy: COMMIT,
    onNpm: false,
    hasRelease: false,
    differs: false,
    ...more,
  };
}

/**
 * Versions the test knows are ones.
 *
 * decisions/027-release-tool.md
 */
const versions = (...texts: string[]) => texts.map((text) => parseVersion(text) as Version);

describe("decide", () => {
  it("releases a new version: npm, then the tag, then the GitHub release", () => {
    expect(decide(state("0.2.0", { released: versions("0.1.0") }))).toEqual({
      kind: "release",
      tag: "app--v0.2.0",
      version: "0.2.0",
      prerelease: false,
      steps: ["publish", "tag", "release"],
    });
  });

  it("has no npm step for a part npm does not publish, or one npm already has", () => {
    expect(decide(state("0.2.0", { onNpm: null }))).toMatchObject({ steps: ["tag", "release"] });
    expect(decide(state("0.2.0", { onNpm: true }))).toMatchObject({ steps: ["tag", "release"] });
  });

  it("releases a pre-release after the release before it, marked as one", () => {
    expect(decide(state("1.0.0-rc.1", { released: versions("0.9.0") }))).toMatchObject({
      kind: "release",
      prerelease: true,
    });
  });

  it("refuses a version below one already released", () => {
    expect(decide(state("0.1.1", { released: versions("0.1.0", "0.2.0", "0.1.2") }))).toEqual({
      kind: "refuse",
      reason:
        "0.1.1 is below 0.2.0, already released; a version is never released after a newer one",
    });
  });

  it("orders a pre-release below its release", () => {
    expect(decide(state("1.0.0-rc.2", { released: versions("1.0.0") }))).toMatchObject({
      kind: "refuse",
    });
    expect(decide(state("1.0.0", { released: versions("1.0.0-rc.2") }))).toMatchObject({
      kind: "release",
    });
  });

  it("finishes a half-done release with what it lacks", () => {
    const tagged = { tagged: COMMIT, released: versions("0.2.0") };
    expect(decide(state("0.2.0", { ...tagged, onNpm: true }))).toMatchObject({
      steps: ["release"],
    });
    expect(decide(state("0.2.0", { ...tagged, hasRelease: true }))).toMatchObject({
      steps: ["publish"],
    });
  });

  it("finishes it from a later commit while the part is as tagged", () => {
    expect(decide(state("0.2.0", { tagged: "b".repeat(40), onNpm: true }))).toMatchObject({
      kind: "release",
      steps: ["release"],
    });
  });

  it("refuses to finish it from a commit where the part differs from the tagged one", () => {
    expect(decide(state("0.2.0", { tagged: "b".repeat(40), differs: true }))).toEqual({
      kind: "refuse",
      reason: `app--v0.2.0 is for ${"b".repeat(40)}, where app differ from this commit's; rerun the release of that commit`,
    });
  });

  it("refuses to release it from a later commit where the part differs from the one that set it", () => {
    expect(decide(state("0.2.0", { setBy: "c".repeat(40), differs: true }))).toEqual({
      kind: "refuse",
      reason: `app--v0.2.0 is for ${"c".repeat(40)}, where app differ from this commit's; rerun the release of that commit`,
    });
  });

  it("skips a version fully released, whatever changed since", () => {
    expect(
      decide(
        state("0.2.0", { tagged: "b".repeat(40), onNpm: true, hasRelease: true, differs: true })
      )
    ).toEqual({
      kind: "skip",
      reason: "app--v0.2.0 is already released",
    });
  });

  it("skips a part without a manifest, and the placeholder", () => {
    expect(decide({ ...state("0.1.0"), manifest: null })).toEqual({
      kind: "skip",
      reason: "no manifest at app/package.json yet",
    });
    expect(decide(state("0.0.0"))).toEqual({
      kind: "skip",
      reason: "0.0.0 is the placeholder, never released",
    });
  });

  it("names a tag after the part's prefix", () => {
    expect(
      tagOf({ ...part, tagPrefix: "v" }, { name: "@example/app", version: "1.0.0", npm: true })
    ).toBe("v1.0.0");
  });
});
