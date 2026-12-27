/**
 * Each part's next release, from what git holds for it: its manifest, the
 * versions it has released, and its commits since. Pure; the steps read git.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import {
  type Change,
  type Commit,
  changelogEntry,
  changeOf,
  isReleaseVersion,
  KINDS,
  nextVersion,
} from "./changelog-plan.ts";
import type { PartSettings } from "./settings.ts";
import { compareVersions, formatVersion, parseVersion, type Version } from "./version.ts";

/**
 * What a part's manifest says: its name, its version, and whether it is
 * published to npm, which a `package.json` not marked private is.
 *
 * decisions/027-release-tool.md
 */
export interface Manifest {
  name: string;
  version: string;
  npm: boolean;
}

/**
 * A package's name, with or without a scope.
 *
 * decisions/027-release-tool.md
 */
const PACKAGE_NAME = /^(?:@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/;

/**
 * The manifest at `path` from its text; throws, naming the file, when it holds
 * no name or version a release can use, one with build metadata too. A part
 * whose version lives in its tags reads only its name: never published, its
 * version the placeholder until its tags say otherwise.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function parseManifest(path: string, text: string, fromTags = false): Manifest {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} is not JSON: ${(error as Error).message}`);
  }
  const { name, version, private: hidden } = (parsed ?? {}) as Record<string, unknown>;
  if (typeof name !== "string" || !PACKAGE_NAME.test(name)) {
    throw new Error(`${path} names no package`);
  }
  if (fromTags) return { name, version: "0.0.0", npm: false };
  if (typeof version !== "string" || parseVersion(version) === null) {
    throw new Error(`${path} holds no version`);
  }
  // Build metadata orders nothing, so a tag could not tell two such versions apart.
  if (version.includes("+")) throw new Error(`${path}: a release version has no build metadata`);
  return { name, version, npm: path.endsWith("package.json") && hidden !== true };
}

/**
 * Where a part's tags start: its setting, or its name without a scope and
 * `--v`.
 *
 * decisions/027-release-tool.md
 */
export function tagPrefixOf(part: PartSettings, manifest: Manifest): string {
  return part.tagPrefix ?? `${manifest.name.replace(/^@[^/]+\//, "")}--v`;
}

/**
 * The versions among `tags` that start with `prefix`, oldest first; a tag
 * whose rest is no version, or one with build metadata, is not a release.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function releasedVersions(tags: readonly string[], prefix: string): Version[] {
  return tags
    .filter((tag) => tag.startsWith(prefix) && !tag.includes("+"))
    .map((tag) => parseVersion(tag.slice(prefix.length)))
    .filter((version): version is Version => version !== null)
    .sort(compareVersions);
}

/**
 * The tag prefix two parts share, which would make one's tags the other's
 * releases, or `undefined`; a part without a usable manifest shares only the
 * prefix it sets.
 *
 * decisions/027-release-tool.md
 */
export function repeatedTagPrefix(
  states: readonly Pick<PartState, "part" | "manifest">[]
): string | undefined {
  const prefixes = states.flatMap(({ part, manifest }) =>
    manifest === null ? [part.tagPrefix ?? []].flat() : [tagPrefixOf(part, manifest)]
  );
  return prefixes.find((prefix, index) => prefixes.indexOf(prefix) !== index);
}

/**
 * What git holds for one part at the commit a release is planned from.
 *
 * decisions/027-release-tool.md
 */
export interface PartState {
  part: PartSettings;
  /** `null` when the part has no manifest there yet. */
  manifest: Manifest | null;
  /** Its released versions, oldest first. */
  released: Version[];
  /** Its commits since its latest release, oldest first. */
  sinceLatest: Commit[];
  /** Its commits since its latest release that is no pre-release, oldest first. */
  sinceStable: Commit[];
}

/**
 * One part's plan: nothing to plan without a manifest; a manifest version not
 * yet released, so a release is still to finish; no commit since its latest
 * release; or the release to make.
 *
 * decisions/027-release-tool.md
 */
export type PartPlan =
  | { status: "no-manifest"; part: PartSettings }
  | { status: "unfinished"; part: PartSettings; manifest: Manifest }
  | { status: "unchanged"; part: PartSettings; manifest: Manifest; released: string }
  | {
      status: "release";
      part: PartSettings;
      manifest: Manifest;
      released: string | null;
      /** Every version released so far, oldest first. */
      earlier: string[];
      next: string;
      tag: string;
      reasons: string[];
      changes: Change[];
      entry: string;
    };

/**
 * What to plan: a pre-release identifier or `null`, the date for the entry,
 * and the repository its links point into.
 *
 * decisions/027-release-tool.md
 */
export interface PlanOptions {
  pre: string | null;
  date: string;
  repository: string;
}

/**
 * The plan for one part. A pre-release lists the commits since the latest
 * release; a release, those since the latest that was no pre-release, so it
 * lists everything its pre-releases held, and follows a pre-release with no
 * commit since.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function planPart(state: PartState, options: PlanOptions): PartPlan {
  const { part, manifest, released } = state;
  if (manifest === null) return { status: "no-manifest", part };
  const stable = released.filter((version) => version.pre.length === 0);
  const tagged = released.some((version) => formatVersion(version) === manifest.version);
  if (isReleaseVersion(manifest.version) && !tagged)
    return { status: "unfinished", part, manifest };
  const latest = released.at(-1);
  const listed = options.pre === null ? state.sinceStable : state.sinceLatest;
  if (latest !== undefined && listed.length === 0) {
    return { status: "unchanged", part, manifest, released: formatVersion(latest) };
  }
  const changes = listed.map(changeOf);
  const pre = options.pre === null ? null : { id: options.pre, released };
  // The version follows everything since the latest release that is no
  // pre-release, whatever the entry lists.
  const sinceStable = state.sinceStable.map(changeOf);
  const { version, reasons } = nextVersion(
    stable.at(-1) ?? null,
    sinceStable,
    pre,
    part.firstVersion
  );
  return {
    status: "release",
    part,
    manifest,
    released: latest === undefined ? null : formatVersion(latest),
    earlier: released.map(formatVersion),
    next: version,
    tag: `${tagPrefixOf(part, manifest)}${version}`,
    reasons,
    changes,
    entry: changelogEntry(version, options.date, changes, options.repository),
  };
}

/**
 * The plans as lines a person reads: each part's next version and why, then
 * its changes by kind, or why it has none.
 *
 * decisions/027-release-tool.md
 */
export function report(plans: readonly PartPlan[]): string[] {
  return plans.flatMap((plan): string[] => {
    if (plan.status === "no-manifest")
      return [`${plan.part.folder}: no manifest at ${plan.part.manifest} yet`];
    const name = plan.manifest.name;
    if (plan.status === "unfinished") {
      return [
        `${name}: ${plan.manifest.version} is in its manifest but not released yet; finish that release first`,
      ];
    }
    if (plan.status === "unchanged") return [`${name}: nothing to release since ${plan.released}`];
    const lines = [
      `${name}: ${plan.released ?? "never released"} -> ${plan.next}`,
      `  ${plan.reasons.join("; ")}`,
    ];
    for (const kind of KINDS) {
      for (const change of plan.changes.filter((candidate) => candidate.kind === kind)) {
        const pull = change.pull === null ? "" : ` (#${change.pull})`;
        lines.push(`  ${kind}: ${change.description}${pull}`);
      }
    }
    return lines;
  });
}
