/**
 * Semantic versions: read, ordered as semver orders them, and raised.
 *
 * decisions/027-release-tool.md
 */

import { describe, expect, it } from "vitest";
import { compareVersions, formatVersion, parseVersion, raise, type Version } from "../version.ts";

/**
 * A version the test knows is one.
 *
 * decisions/027-release-tool.md
 */
const v = (text: string) => parseVersion(text) as Version;

describe("parseVersion", () => {
  it("reads a release, a pre-release and a build", () => {
    expect(parseVersion("1.2.3")).toEqual({ major: 1, minor: 2, patch: 3, pre: [] });
    expect(parseVersion("1.0.0-rc.1")).toEqual({ major: 1, minor: 0, patch: 0, pre: ["rc", 1] });
    expect(parseVersion("1.0.0-alpha-2.x9+build.7")).toEqual({
      major: 1,
      minor: 0,
      patch: 0,
      pre: ["alpha-2", "x9"],
    });
  });

  it.each(["1.2", "v1.2.3", "01.2.3", "1.2.3-", "1.2.3-01", "1.2.3-a..b", "1.2.3 ", "x"])(
    "refuses %j",
    (text) => {
      expect(parseVersion(text)).toBeNull();
    }
  );
});

describe("compareVersions", () => {
  it("orders the list semver gives, a pre-release before its release", () => {
    const ordered = [
      "0.9.9",
      "1.0.0-alpha",
      "1.0.0-alpha.1",
      "1.0.0-alpha.beta",
      "1.0.0-beta",
      "1.0.0-beta.2",
      "1.0.0-beta.11",
      "1.0.0-rc.1",
      "1.0.0",
      "1.0.1",
      "1.1.0",
      "2.0.0",
    ];
    const shuffled = [...ordered].reverse().map(v);
    expect(shuffled.sort(compareVersions).map(formatVersion)).toEqual(ordered);
  });

  it("puts a numbered identifier before a worded one, and compares past an equal one", () => {
    expect(compareVersions(v("1.0.0-alpha"), v("1.0.0-1"))).toBe(1);
    expect(compareVersions(v("1.0.0-1"), v("1.0.0-alpha"))).toBe(-1);
    expect(compareVersions(v("1.0.0-rc.1"), v("1.0.0-rc.2"))).toBe(-1);
    expect(compareVersions(v("1.0.0-rc.b"), v("1.0.0-rc.a"))).toBe(1);
  });

  it("finds a version equal to itself, its build aside", () => {
    expect(compareVersions(v("1.0.0-rc.1"), v("1.0.0-rc.1+b"))).toBe(0);
    expect(compareVersions(v("1.0.0"), v("1.0.0"))).toBe(0);
  });
});

describe("raise", () => {
  it("raises each number and starts the ones below again", () => {
    expect(formatVersion(raise(v("1.2.3"), "major"))).toBe("2.0.0");
    expect(formatVersion(raise(v("1.2.3"), "minor"))).toBe("1.3.0");
    expect(formatVersion(raise(v("1.2.3"), "patch"))).toBe("1.2.4");
  });

  it("drops a pre-release", () => {
    expect(formatVersion(raise(v("1.2.3-rc.1"), "patch"))).toBe("1.2.4");
  });
});
