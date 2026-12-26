/**
 * What releasing one part still takes, from what is already done: published
 * to npm, tagged, given its GitHub release. Pure; `release-steps.ts` reads the
 * state and does the steps.
 *
 * decisions/027-release-tool.md
 */

import { isReleaseVersion } from "./changelog-plan.ts";
import { type Manifest, tagPrefixOf } from "./next-version-plan.ts";
import type { PartSettings } from "./settings.ts";
import { compareVersions, formatVersion, parseVersion, type Version } from "./version.ts";

/**
 * One part's state at the commit being released.
 *
 * decisions/027-release-tool.md
 */
export interface ReleaseState {
  part: PartSettings;
  /** `null` when the part has no manifest yet. */
  manifest: Manifest | null;
  /** Every version the part's tags name, oldest first. */
  released: Version[];
  /** The commit being released. */
  commit: string;
  /** The commit the version's tag names, `null` when it has none. */
  tagged: string | null;
  /** The commit that set the version, which its tag goes on, when untagged. */
  setBy: string;
  /** Whether npm has the version; `null` for a part not published there. */
  onNpm: boolean | null;
  /** Whether the tag has its GitHub release. */
  hasRelease: boolean;
  /** Whether the part's paths differ between the commit tagged, or to tag, and this one. */
  differs: boolean;
}

/**
 * A step of a release, in the order they are done: npm first, so a failure
 * there leaves nothing tagged.
 *
 * decisions/027-release-tool.md
 */
export type Step = "publish" | "tag" | "release";

/**
 * What to do for one part: nothing, and why; refuse, and why; or the steps
 * still to do.
 *
 * decisions/027-release-tool.md
 */
export type Decision =
  | { kind: "skip"; reason: string }
  | { kind: "refuse"; reason: string }
  | { kind: "release"; tag: string; version: string; prerelease: boolean; steps: Step[] };

/**
 * The tag a manifest's version is released under.
 *
 * decisions/027-release-tool.md
 */
export function tagOf(part: PartSettings, manifest: Manifest): string {
  return `${tagPrefixOf(part, manifest)}${manifest.version}`;
}

/**
 * The decision for one part. A version already tagged gets what it still
 * lacks; one not yet tagged is refused below a version already released, and
 * released otherwise. Either is released from this commit only while the
 * part's paths are as the version's commit has them, so a later run never
 * ships a later change. The placeholder `0.0.0` is never released.
 *
 * decisions/027-release-tool.md
 */
export function decide(state: ReleaseState): Decision {
  const { part, manifest } = state;
  if (manifest === null) return { kind: "skip", reason: `no manifest at ${part.manifest} yet` };
  if (!isReleaseVersion(manifest.version)) {
    return { kind: "skip", reason: `${manifest.version} is the placeholder, never released` };
  }
  const tag = tagOf(part, manifest);
  const version = parseVersion(manifest.version) as Version;
  const prerelease = version.pre.length > 0;
  const publish: Step[] = state.onNpm === false ? ["publish"] : [];
  const moved: Decision = {
    kind: "refuse",
    reason: `${tag} is for ${state.tagged ?? state.setBy}, where ${part.paths.join(", ")} differ from this commit's; rerun the release of that commit`,
  };
  if (state.tagged !== null) {
    const missing: Step[] = [...publish, ...(state.hasRelease ? [] : ["release" as const])];
    if (missing.length === 0) return { kind: "skip", reason: `${tag} is already released` };
    if (state.differs) return moved;
    return { kind: "release", tag, version: manifest.version, prerelease, steps: missing };
  }
  const newer = state.released
    .filter((candidate) => compareVersions(candidate, version) > 0)
    .sort(compareVersions)
    .at(-1);
  if (newer !== undefined) {
    return {
      kind: "refuse",
      reason: `${manifest.version} is below ${formatVersion(newer)}, already released; a version is never released after a newer one`,
    };
  }
  if (state.differs) return moved;
  return {
    kind: "release",
    tag,
    version: manifest.version,
    prerelease,
    // A GitHub release needs its tag, so a version with no tag has none.
    steps: [...publish, "tag", "release"],
  };
}
