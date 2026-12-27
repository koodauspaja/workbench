/**
 * The release pull request's contents: each released part's manifest with its
 * new version, its changelog with the new entry, and the branch, title and
 * body. Pure; `release-pr-steps.ts` reads git and opens it.
 *
 * decisions/027-release-tool.md
 */

import { entryOf } from "./changelog-plan.ts";
import type { PartPlan } from "./next-version-plan.ts";

/**
 * The plan of a part being released.
 *
 * decisions/027-release-tool.md
 */
export type Release = Extract<PartPlan, { status: "release" }>;

/**
 * A manifest's version, as JSON writes the key and its string.
 *
 * decisions/027-release-tool.md
 */
const VERSION_FIELD = /("version"\s*:\s*")([^"\\]*)(")/g;

/**
 * `text`, a manifest, with its top-level version `from` changed to `to` and
 * every other byte kept; throws when no such change gives that, so a nested
 * `version` is never the one changed.
 *
 * decisions/027-release-tool.md
 */
export function withVersion(text: string, from: string, to: string): string {
  const original = JSON.parse(text) as Record<string, unknown>;
  for (const match of text.matchAll(VERSION_FIELD)) {
    if (match[2] !== from) continue;
    const start = match.index + (match[1] as string).length;
    const changed = `${text.slice(0, start)}${to}${text.slice(start + from.length)}`;
    const parsed = JSON.parse(changed) as Record<string, unknown>;
    if (JSON.stringify({ ...parsed, version: from }) === JSON.stringify(original)) return changed;
  }
  throw new Error(`no top-level version ${from} to change`);
}

/**
 * A part's name without its scope.
 *
 * decisions/027-release-tool.md
 */
export function shortName(release: Release): string {
  return release.manifest.name.replace(/^@[^/]+\//, "");
}

/**
 * The parts and versions, as a sentence: `checks 0.2.0, presets 0.1.2 and
 * release 0.1.0`.
 *
 * decisions/027-release-tool.md
 */
function listed(releases: readonly Release[]): string {
  const names = releases.map((release) => `${shortName(release)} ${release.next}`);
  return names.length === 1
    ? (names[0] as string)
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * The branch the release is committed on, one per branch releases are made
 * from, so opening the release again rebuilds the same pull request.
 *
 * decisions/027-release-tool.md
 */
export function branchName(branch: string): string {
  return `release/${branch}`;
}

/**
 * The commit's subject and the pull request's title, which a squash merge
 * makes the subject on the branch merged into.
 *
 * decisions/027-release-tool.md
 */
export function releaseTitle(releases: readonly Release[]): string {
  return `chore: release ${listed(releases)}`;
}

/**
 * The pull request's body: what merging it does, which for a promoted release
 * publishes nothing, then each part's version, why, and its changelog entry.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function releaseBody(releases: readonly Release[], promoted = false): string {
  const parts = releases.map((release) => {
    const entry = release.entry.split("\n").slice(1).join("\n").trim();
    return [
      `## ${release.manifest.name} ${release.released ?? "(first release)"} → ${release.next}`,
      `Why this version: ${release.reasons.join("; ")}.`,
      entry.replaceAll(/^### /gm, "#### "),
    ].join("\n\n");
  });
  return [
    promoted
      ? "Merging this pull request into the release branch releases each part below: tags it and writes its GitHub release."
      : "Merging this pull request releases each part below: publishes it, tags it and writes its GitHub release.",
    "Opened by `koodauspaja-release-pr`. A release pull request has no issue: everything in it came through its own.",
    ...parts,
  ].join("\n\n");
}

/**
 * The parts whose manifest names a version not yet released, which a new
 * release would overtake.
 *
 * decisions/027-release-tool.md
 */
export function unfinished(plans: readonly PartPlan[]): string[] {
  return plans.flatMap((plan) =>
    plan.status === "unfinished" ? [`${plan.manifest.name} ${plan.manifest.version}`] : []
  );
}

/**
 * What a release pull request holds for one part: its manifest's version and
 * its changelog, `null` for either it lacks.
 *
 * decisions/027-release-tool.md
 */
export interface Proposed {
  version: string | null;
  changelog: string | null;
}

/**
 * How a release pull request differs from what the branch it merges into now
 * plans, one line per part: a version other than the one its commits give, a
 * changelog entry missing a pull request merged since it was opened, or a
 * version raised for a part with nothing to release. An entry's wording may
 * be edited by hand, so only its pull requests are held to the plan.
 *
 * decisions/027-release-tool.md
 */
export function staleness(
  plans: readonly PartPlan[],
  proposed: (plan: PartPlan) => Proposed
): string[] {
  return plans.flatMap((plan): string[] => {
    if (plan.status === "no-manifest") return [];
    const { name } = plan.manifest;
    if (plan.status === "unfinished")
      return [`${name} ${plan.manifest.version} is not released yet`];
    const { version, changelog } = proposed(plan);
    if (plan.status === "unchanged") {
      return version === plan.manifest.version
        ? []
        : [`${name}: ${version ?? "no version"} where nothing changed since ${plan.released}`];
    }
    if (version !== plan.next)
      return [`${name}: ${version ?? "no version"} where its commits give ${plan.next}`];
    const entry = changelog === null ? null : entryOf(changelog, plan.next);
    if (entry === null) return [`${name}: no changelog entry for ${plan.next}`];
    const missing = plan.changes
      .flatMap((change) => (change.pull === null ? [] : [`#${change.pull}`]))
      .filter((pull) => !new RegExp(String.raw`${pull}(?!\d)`).test(entry));
    return missing.length === 0
      ? []
      : [`${name} ${plan.next}: its changelog entry lacks ${missing.join(", ")}`];
  });
}
