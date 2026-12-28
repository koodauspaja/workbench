/**
 * Releases each part whose manifest names a version not yet fully released:
 * publishes an npm part, tags the commit and writes the GitHub release from
 * the part's changelog entry. A part refused or failed never stops the
 * others. git, npm and GitHub's CLI are passed in, so the tests need none.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { type Output, processOutput } from "../shared/command.ts";
import type { Env } from "../shared/executable.ts";
import type { Ran } from "../shared/process.ts";
import { runGh, runNpm } from "../shared/programs.ts";
import { changelogEntry, changeOf, entryOf, nextVersion } from "./changelog-plan.ts";
import {
  type Manifest,
  parseManifest,
  releasedVersions,
  repeatedTagPrefix,
  tagPrefixOf,
} from "./next-version-plan.ts";
import {
  type Git,
  gitOutput,
  mergedTags,
  type Deps as PlanDeps,
  partCommits,
  pathspecs,
  defaultDeps as planDeps,
  showFile,
} from "./next-version-steps.ts";
import { type Decision, decide, type ReleaseState } from "./release-plan.ts";
import { type PartSettings, parseSettings, SETTINGS_FILE, type Settings } from "./settings.ts";
import { compareVersions, formatVersion, parseVersion, type Version } from "./version.ts";

/**
 * What the command reads and runs through, passed in for the tests.
 *
 * decisions/027-release-tool.md
 */
export interface Deps extends PlanDeps {
  /** GitHub's CLI, answering what it printed. */
  gh: (args: readonly string[], input?: string) => Ran;
  /** npm, run outside the checkout. */
  npm: (args: readonly string[]) => Ran;
  /** A file's text in the working tree, or `null` when there is none. */
  readFile: (path: string) => string | null;
  /** Who an annotated tag names, as git's environment; empty for git's own identity. */
  tagger: Record<string, string>;
}

/**
 * How to run the command.
 *
 * decisions/027-release-tool.md
 */
export const USAGE = "Usage: koodauspaja-release, with GH_TOKEN, from the commit to release";

/**
 * A commit's full id.
 *
 * decisions/027-release-tool.md
 */
const COMMIT = /^[0-9a-f]{40}(?:[0-9a-f]{24})?$/;

/**
 * npm's settings naming its registry for the package `name`, and for its
 * scope, which npm reads first, whatever any .npmrc says.
 *
 * decisions/027-release-tool.md
 */
function registryOf(name: string): string[] {
  const registry = "https://registry.npmjs.org/";
  const scope = /^@[^/]+/.exec(name)?.[0];
  return [`--registry=${registry}`, ...(scope ? [`--${scope}:registry=${registry}`] : [])];
}

/**
 * Whether npm has `name` at `version`. A package npm does not know has none;
 * any other failure throws, so an unread answer never publishes twice.
 *
 * decisions/027-release-tool.md
 */
export function onNpm(deps: Deps, manifest: Manifest): boolean {
  const version = `${manifest.name}@${manifest.version}`;
  const viewed = deps.npm(["view", version, "version", ...registryOf(manifest.name)]);
  if (viewed.ok) return viewed.stdout.trim() !== "";
  if (viewed.stderr.includes("E404")) return false;
  throw new Error(
    `npm could not say whether it has ${manifest.name}@${manifest.version}: ${viewed.stderr.trim()}`
  );
}

/**
 * Whether `tag` has its GitHub release; any failure but its absence throws.
 *
 * decisions/027-release-tool.md
 */
export function hasRelease(deps: Pick<Deps, "gh">, repository: string, tag: string): boolean {
  const viewed = deps.gh(["release", "view", tag, "--repo", repository, "--json", "tagName"]);
  if (viewed.ok) return true;
  if (viewed.stderr.includes("release not found")) return false;
  throw new Error(`GitHub could not say whether ${tag} has a release: ${viewed.stderr.trim()}`);
}

/**
 * The newest commit up to `commit` that touched a line of `path` setting a
 * version to `version`, however spaced, whose manifest's top-level version is
 * it and whose parent's is not: the release commit that set it, never one
 * that only reformatted it or changed a nested version; `commit` when none
 * did. A manifest read here need hold nothing else a release needs.
 *
 * decisions/027-release-tool.md
 */
export function versionCommit(git: Git, path: string, version: string, commit: string): string {
  // A bracket is literal in any regular expression git reads.
  const field = `"version"[[:space:]]*:[[:space:]]*"${version.replaceAll(/[.+]/g, "[$&]")}"`;
  // As text whatever .gitattributes says, or a manifest marked binary has no lines to match.
  const args = ["log", "--format=%H %P", "--text", "--no-textconv", `-G${field}`, commit, "--"];
  // The top-level version at `ref`, none when the manifest there is not JSON.
  const at = (ref: string) => {
    const text = showFile(git, ref, path) ?? "null";
    try {
      return (JSON.parse(text) as { version?: unknown } | null)?.version;
    } catch {
      return undefined;
    }
  };
  const found = gitOutput(git, [...args, `:(top)${path}`])
    .split("\n")
    .map((line) => line.split(" "))
    .find(
      ([candidate, parent]) =>
        candidate && at(candidate) === version && (!parent || at(parent) !== version)
    );
  return found?.[0] ?? commit;
}

/**
 * One part's state at `commit`, read from the working tree, the tags and the
 * registries.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function releaseState(
  deps: Deps,
  settings: Settings,
  part: PartSettings,
  commit: string,
  tags: readonly string[]
): ReleaseState {
  const text = deps.readFile(part.manifest);
  const none = {
    part,
    released: [],
    commit,
    tagged: null,
    setBy: commit,
    onNpm: null,
    hasRelease: false,
    differs: false,
  };
  if (text === null) return { ...none, manifest: null };
  if (part.versionFrom === "tags") {
    return tagState(deps, settings, part, commit, tags, parseManifest(part.manifest, text, true));
  }
  const manifest = parseManifest(part.manifest, text);
  const prefix = tagPrefixOf(part, manifest);
  const tag = `${prefix}${manifest.version}`;
  const released = releasedVersions(tags, prefix);
  if (manifest.version === "0.0.0") return { ...none, manifest, released };
  const tagged = tags.includes(tag)
    ? gitOutput(deps.git, ["rev-list", "-n", "1", `refs/tags/${tag}`]).trim()
    : null;
  const setBy = tagged ?? versionCommit(deps.git, part.manifest, manifest.version, commit);
  const diff = ["diff", "--name-only", setBy, commit, "--", ...pathspecs(part)];
  return {
    ...none,
    manifest,
    released,
    tagged,
    setBy,
    onNpm: manifest.npm ? onNpm(deps, manifest) : null,
    hasRelease: tagged !== null && hasRelease(deps, settings.repository, tag),
    differs: gitOutput(deps.git, diff).trim() !== "",
  };
}

/**
 * The state of a part whose version lives in its tags, released by promotion:
 * a tag of its already on `commit` is the version, so a rerun finishes it;
 * otherwise its commits since its latest tag give the next, as its release
 * pull request planned; with none, its latest tag stands, already released.
 *
 * decisions/052-release-apps.md
 */
function tagState(
  deps: Deps,
  settings: Settings,
  part: PartSettings,
  commit: string,
  tags: readonly string[],
  read: Manifest
): ReleaseState {
  const prefix = tagPrefixOf(part, read);
  const released = releasedVersions(tags, prefix);
  const here = releasedVersions(
    gitOutput(deps.git, ["tag", "--points-at", commit]).split("\n"),
    prefix
  );
  const latest = released.at(-1);
  const stable = released.findLast((version) => version.pre.length === 0);
  const from = stable === undefined ? null : `${prefix}${formatVersion(stable)}`;
  const changes = partCommits(deps.git, from, commit, part).map(changeOf);
  const next = nextVersion(stable ?? null, changes, null, part.firstVersion).version;
  const unchanged = changes.length === 0 && latest !== undefined ? formatVersion(latest) : next;
  const version = here.length > 0 ? formatVersion(here.at(-1) as Version) : unchanged;
  const tag = `${prefix}${version}`;
  const tagged = tags.includes(tag)
    ? gitOutput(deps.git, ["rev-list", "-n", "1", `refs/tags/${tag}`]).trim()
    : null;
  const diff = ["diff", "--name-only", tagged ?? commit, commit, "--", ...pathspecs(part)];
  return {
    part,
    manifest: { ...read, version },
    released,
    commit,
    tagged,
    setBy: commit,
    onNpm: null,
    hasRelease: tagged !== null && hasRelease(deps, settings.repository, tag),
    differs: gitOutput(deps.git, diff).trim() !== "",
  };
}

/**
 * The GitHub release's notes: the version's entry in the part's changelog, or,
 * when it has none, an entry from the part's commits since the release before
 * it, so a version bumped by hand still says what it holds.
 *
 * decisions/027-release-tool.md
 */
export function releaseNotes(
  deps: Deps,
  settings: Settings,
  state: ReleaseState,
  version: string
): string {
  const { part } = state;
  const manifest = state.manifest as Manifest;
  const entry = entryOf(deps.readFile(part.changelog) ?? "", version);
  if (entry !== null) return entry;
  const current = parseVersion(version) as Version;
  // A release lists what its pre-releases held, as its plan does.
  const listed = (candidate: Version) => current.pre.length > 0 || candidate.pre.length === 0;
  const before = state.released.findLast((c) => listed(c) && compareVersions(c, current) < 0);
  const from =
    before === undefined ? null : `${tagPrefixOf(part, manifest)}${formatVersion(before)}`;
  const changes = partCommits(deps.git, from, state.commit, part).map(changeOf);
  return changelogEntry(version, deps.today(), changes, settings.repository)
    .split("\n")
    .slice(1)
    .join("\n")
    .trim();
}

/**
 * Does one step of a part's release; throws with what failed.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
function doStep(
  deps: Deps,
  settings: Settings,
  state: ReleaseState,
  decision: Extract<Decision, { kind: "release" }>,
  step: string
): void {
  const { tag, prerelease, version } = decision;
  if (step === "publish") {
    // A pre-release goes under `next`, so no project gets one unasked.
    const tag = prerelease ? ["--tag", "next"] : [];
    const folder = resolve(dirname(state.part.manifest));
    const ran = deps.npm([
      "publish",
      "--ignore-scripts",
      ...registryOf((state.manifest as Manifest).name),
      ...tag,
      folder,
    ]);
    if (!ran.ok) throw new Error(`npm publish failed: ${ran.stderr.trim()}`);
  } else if (step === "tag") {
    // Untagged, so the version's own commit: a later run tags it, not itself.
    // Annotated, so the tag says who made it and when.
    gitOutput(deps.git, ["tag", "-a", tag, "-m", tag, state.setBy], undefined, deps.tagger);
    gitOutput(deps.git, ["push", "--quiet", "origin", `refs/tags/${tag}`]);
  } else {
    const notes = releaseNotes(deps, settings, state, version);
    const ran = deps.gh(
      [
        "release",
        "create",
        tag,
        "--repo",
        settings.repository,
        "--verify-tag",
        "--title",
        tag,
        "--notes-file",
        "-",
        ...(prerelease ? ["--prerelease"] : []),
      ],
      notes
    );
    if (!ran.ok) throw new Error(`gh release create failed: ${ran.stderr.trim()}`);
  }
}

/**
 * Releases one part and answers whether it went well, saying what it did.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function releasePart(
  deps: Deps,
  settings: Settings,
  part: PartSettings,
  commit: string,
  tags: readonly string[],
  output: Output
): boolean {
  const label = part.folder === "." ? "the repository" : part.folder;
  try {
    const state = releaseState(deps, settings, part, commit, tags);
    const decision = decide(state);
    if (decision.kind === "skip") {
      output.out(`${label}: ${decision.reason}`);
      return true;
    }
    if (decision.kind === "refuse") {
      output.err(`${label}: refused: ${decision.reason}`);
      return false;
    }
    for (const step of decision.steps) doStep(deps, settings, state, decision, step);
    output.out(`${label}: ${decision.tag}: ${decision.steps.join(", ")}`);
    return true;
  } catch (error) {
    output.err(`${label}: failed: ${(error as Error).message}`);
    return false;
  }
}

/**
 * The command: releases every part from the commit `GITHUB_SHA` names, or
 * `HEAD`, and exits 1 when any part was refused or failed.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function runCommand(argv: readonly string[], env: Env, deps: Deps, output: Output): number {
  if (argv.length > 2) {
    output.err(USAGE);
    return 1;
  }
  try {
    const text = deps.readFile(SETTINGS_FILE);
    if (text === null) throw new Error(`no ${SETTINGS_FILE} here`);
    const settings = parseSettings(text);
    const commit = env.GITHUB_SHA || gitOutput(deps.git, ["rev-parse", "HEAD"]).trim();
    if (!COMMIT.test(commit)) throw new Error(`${commit} is not a commit id`);
    // Promoted, a release is a commit on the release branch, never one elsewhere.
    const release = `refs/remotes/origin/${settings.promoteTo}`;
    const onRelease = ["merge-base", "--is-ancestor", commit, release];
    if (settings.promoteTo !== null && !deps.git(onRelease).ok) {
      throw new Error(
        `${commit} is not on ${settings.promoteTo}, which releases are promoted into`
      );
    }
    // Rewritten by a squash or a rebase, a promotion's commits are not the main
    // branch's, so the next plan would count them again: a merge, or the main
    // branch's own commit, is all a release branch takes.
    const parents = gitOutput(deps.git, ["log", "-1", "--format=%P", commit]).trim().split(" ");
    const main = ["merge-base", "--is-ancestor", commit, `refs/remotes/origin/${settings.branch}`];
    if (settings.promoteTo !== null && parents.length === 1 && !deps.git(main).ok) {
      throw new Error(
        `${commit} is neither a merge nor ${settings.branch}'s: merge into ${settings.promoteTo} with a merge commit, then rerun`
      );
    }
    // A tag on a branch not merged is no release of this commit's.
    const tags = mergedTags(deps.git, commit);
    // A manifest that cannot be used fails its own part, below, and no other.
    const manifests = settings.parts.map((part) => {
      try {
        const text = deps.readFile(part.manifest) ?? "";
        return { part, manifest: parseManifest(part.manifest, text, part.versionFrom === "tags") };
      } catch {
        return { part, manifest: null };
      }
    });
    const repeated = repeatedTagPrefix(manifests);
    if (repeated !== undefined) throw new Error(`two parts are tagged ${repeated}…`);
    let passed = true;
    for (const part of settings.parts) {
      if (!releasePart(deps, settings, part, commit, tags, output)) passed = false;
    }
    return passed ? 0 : 1;
  } catch (error) {
    output.err(`Could not release: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * Who an annotated tag names: in a GitHub workflow, where git has no identity
 * of its own, GitHub's Actions bot by its noreply address; elsewhere git's.
 *
 * decisions/052-release-apps.md
 */
export function taggerOf(env: Env): Record<string, string> {
  if (env.GITHUB_ACTIONS !== "true") return {};
  const name = "github-actions[bot]";
  return {
    GIT_COMMITTER_NAME: name,
    GIT_COMMITTER_EMAIL: `41898282+${name}@users.noreply.github.com`,
  };
}

/**
 * Runs git, GitHub's CLI and npm from their absolute paths, and reads files
 * from the folder it runs in.
 *
 * decisions/027-release-tool.md
 */
export const defaultDeps: Deps = {
  ...planDeps,
  gh: runGh,
  npm: runNpm,
  tagger: taggerOf(process.env),
  readFile: (path) => {
    try {
      return readFileSync(path, "utf8");
    } catch (error) {
      // Only a file that is not there is none: an unreadable one never skips its part.
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  },
};

/**
 * Runs the command on this process's arguments, environment and streams.
 *
 * decisions/027-release-tool.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, process.env, defaultDeps, processOutput()));
}
