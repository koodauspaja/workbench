/**
 * Semantic versions: reading one, ordering two as semver orders them, a
 * pre-release before its release, and raising one by a bump.
 *
 * decisions/027-release-tool.md
 */

/**
 * A version taken apart. `pre` holds a pre-release's identifiers, numbers as
 * numbers, and is empty for a release.
 *
 * decisions/027-release-tool.md
 */
export interface Version {
  major: number;
  minor: number;
  patch: number;
  pre: (string | number)[];
}

/**
 * Which number a release raises.
 *
 * decisions/027-release-tool.md
 */
export type Bump = "major" | "minor" | "patch";

/**
 * A number with no leading zero, as semver writes one.
 *
 * decisions/027-release-tool.md
 */
const NUMBER = String.raw`0|[1-9]\d*`;

/**
 * A pre-release identifier: a number with no leading zero, or letters, digits
 * and hyphens with at least one that is not a digit.
 *
 * decisions/027-release-tool.md
 */
const IDENTIFIER = String.raw`(?:${NUMBER}|\d*[a-zA-Z-][0-9a-zA-Z-]*)`;

/**
 * A whole version, with an optional pre-release and build, which is read and
 * left out of the order.
 *
 * decisions/027-release-tool.md
 */
const VERSION = new RegExp(
  String.raw`^(${NUMBER})\.(${NUMBER})\.(${NUMBER})(?:-(${IDENTIFIER}(?:\.${IDENTIFIER})*))?(?:\+[0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*)?$`
);

/**
 * `text` as a version, or `null` when it is not one.
 *
 * decisions/027-release-tool.md
 */
export function parseVersion(text: string): Version | null {
  const match = VERSION.exec(text);
  if (match === null) return null;
  const [, major, minor, patch, pre] = match;
  return {
    major: Number(major),
    minor: Number(minor),
    patch: Number(patch),
    pre: pre === undefined ? [] : pre.split(".").map((id) => (/^\d+$/.test(id) ? Number(id) : id)),
  };
}

/**
 * The order of two pre-release identifiers: numbers below words, numbers by
 * value, words by their characters.
 *
 * decisions/027-release-tool.md
 */
function compareIdentifiers(a: string | number, b: string | number): number {
  if (typeof a === "number" && typeof b === "number") return Math.sign(a - b);
  if (typeof a === "number") return -1;
  if (typeof b === "number") return 1;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/**
 * Below zero when `a` comes before `b`, zero when they are the same version,
 * above zero when after. A pre-release comes before its release, and a longer
 * run of identifiers after a shorter one it starts with.
 *
 * decisions/027-release-tool.md
 */
export function compareVersions(a: Version, b: Version): number {
  const core = Math.sign(a.major - b.major || a.minor - b.minor || a.patch - b.patch);
  if (core !== 0) return core;
  if (a.pre.length === 0 || b.pre.length === 0) return Math.sign(b.pre.length - a.pre.length);
  for (let index = 0; index < Math.min(a.pre.length, b.pre.length); index++) {
    const order = compareIdentifiers(
      a.pre[index] as string | number,
      b.pre[index] as string | number
    );
    if (order !== 0) return order;
  }
  return Math.sign(a.pre.length - b.pre.length);
}

/**
 * A version written out, without a build.
 *
 * decisions/027-release-tool.md
 */
export function formatVersion(version: Version): string {
  const core = `${version.major}.${version.minor}.${version.patch}`;
  return version.pre.length === 0 ? core : `${core}-${version.pre.join(".")}`;
}

/**
 * The release after `version` by `bump`, the numbers below the raised one
 * starting again at 0.
 *
 * decisions/027-release-tool.md
 */
export function raise(version: Version, bump: Bump): Version {
  if (bump === "major") return { major: version.major + 1, minor: 0, patch: 0, pre: [] };
  if (bump === "minor")
    return { major: version.major, minor: version.minor + 1, patch: 0, pre: [] };
  return { major: version.major, minor: version.minor, patch: version.patch + 1, pre: [] };
}
