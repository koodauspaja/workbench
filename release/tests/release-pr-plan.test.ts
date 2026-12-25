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
  paths: [folder],
  exclude: [],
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

  it("names the branch and title after each part and version", () => {
    expect(shortName(one[0] as Release)).toBe("app");
    expect(branchName(one)).toBe("release/app-0.2.0");
    expect(branchName(three)).toBe("release/app-0.2.0-lib-1.0.1-cli-0.1.0");
    expect(releaseTitle(one)).toBe("chore: release app 0.2.0");
    expect(releaseTitle(three)).toBe("chore: release app 0.2.0, lib 1.0.1 and cli 0.1.0");
  });

  it("says what merging does, then each part's version, why, and its entry", () => {
    const body = releaseBody([one[0] as Release, three[2] as Release]);
    expect(body).toContain("Merging this pull request releases each part below");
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
