/**
 * Releases each part whose manifest names a version not yet fully released:
 * publishes an npm part, tags the commit and writes the GitHub release from
 * the part's changelog entry. A part refused or failed never stops the
 * others. git, npm and GitHub's CLI are passed in, so the tests need none.
 *
 * decisions/027-release-tool.md
 */

import { readFileSync } from "node:fs";
import { type Output, processOutput } from "../shared/command.ts";
import type { Env } from "../shared/executable.ts";
import type { Ran } from "../shared/process.ts";
import { changelogEntry, changeOf, entryOf } from "./changelog-plan.ts";
import {
  type Manifest,
  parseManifest,
  releasedVersions,
  tagPrefixOf,
} from "./next-version-plan.ts";
import {
  type Git,
  gitOutput,
  type Deps as PlanDeps,
  partCommits,
  pathspecs,
  defaultDeps as planDeps,
} from "./next-version-steps.ts";
import { runGh, runNpm } from "./programs.ts";
import { type Decision, decide, type ReleaseState } from "./release-plan.ts";
import { VERSION_FIELD } from "./release-pr-plan.ts";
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
  /** npm, run in `cwd`. */
  npm: (args: readonly string[], cwd: string) => Ran;
  /** A file's text in the working tree, or `null` when there is none. */
  readFile: (path: string) => string | null;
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
 * Whether npm has `name` at `version`. A package npm does not know has none;
 * any other failure throws, so an unread answer never publishes twice.
 *
 * decisions/027-release-tool.md
 */
export function onNpm(deps: Deps, manifest: Manifest, folder: string): boolean {
  const viewed = deps.npm(["view", `${manifest.name}@${manifest.version}`, "version"], folder);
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
 * The newest commit up to `commit` that changed how often `path`, whose text
 * is `text`, sets its version to `version`: the release commit that set it,
 * never one that only reformatted it; `commit` when none did.
 *
 * decisions/027-release-tool.md
 */
export function versionCommit(
  git: Git,
  path: string,
  text: string,
  version: string,
  commit: string
): string {
  const field = [...text.matchAll(VERSION_FIELD)].find((match) => match[2] === version)?.[0];
  if (field === undefined) return commit;
  const args = ["log", "-1", "--format=%H", `-S${field}`, commit, "--", `:(top)${path}`];
  return gitOutput(git, args).trim() || commit;
}

/**
 * One part's state at `commit`, read from the working tree, the tags and the
 * registries.
 *
 * decisions/027-release-tool.md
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
  const manifest = parseManifest(part.manifest, text);
  const prefix = tagPrefixOf(part, manifest);
  const tag = `${prefix}${manifest.version}`;
  const released = releasedVersions(tags, prefix);
  if (manifest.version === "0.0.0") return { ...none, manifest, released };
  const tagged = tags.includes(tag)
    ? gitOutput(deps.git, ["rev-list", "-n", "1", `refs/tags/${tag}`]).trim()
    : null;
  const setBy = tagged ?? versionCommit(deps.git, part.manifest, text, manifest.version, commit);
  const differs =
    setBy !== commit &&
    gitOutput(deps.git, ["diff", "--name-only", setBy, commit, "--", ...pathspecs(part)]).trim() !==
      "";
  return {
    part,
    manifest,
    released,
    commit,
    tagged,
    setBy,
    onNpm: manifest.npm ? onNpm(deps, manifest, part.folder) : null,
    hasRelease: tagged !== null && hasRelease(deps, settings.repository, tag),
    differs,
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
  const entry = entryOf(deps.readFile(`${part.folder}/CHANGELOG.md`) ?? "", version);
  if (entry !== null) return entry;
  const current = parseVersion(version) as Version;
  const before = state.released
    .filter((candidate) => compareVersions(candidate, current) < 0)
    .at(-1);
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
    const ran = deps.npm(
      ["publish", "--ignore-scripts", ...(prerelease ? ["--tag", "next"] : [])],
      state.part.folder
    );
    if (!ran.ok) throw new Error(`npm publish failed: ${ran.stderr.trim()}`);
  } else if (step === "tag") {
    // Untagged, so the version's own commit: a later run tags it, not itself.
    gitOutput(deps.git, ["tag", tag, state.setBy]);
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
 */
export function releasePart(
  deps: Deps,
  settings: Settings,
  part: PartSettings,
  commit: string,
  tags: readonly string[],
  output: Output
): boolean {
  try {
    const state = releaseState(deps, settings, part, commit, tags);
    const decision = decide(state);
    if (decision.kind === "skip") {
      output.out(`${part.folder}: ${decision.reason}`);
      return true;
    }
    if (decision.kind === "refuse") {
      output.err(`${part.folder}: refused: ${decision.reason}`);
      return false;
    }
    for (const step of decision.steps) doStep(deps, settings, state, decision, step);
    output.out(`${part.folder}: ${decision.tag}: ${decision.steps.join(", ")}`);
    return true;
  } catch (error) {
    output.err(`${part.folder}: failed: ${(error as Error).message}`);
    return false;
  }
}

/**
 * The command: releases every part from the commit `GITHUB_SHA` names, or
 * `HEAD`, and exits 1 when any part was refused or failed.
 *
 * decisions/027-release-tool.md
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
    const tags = gitOutput(deps.git, ["tag", "--list"])
      .split("\n")
      .filter((tag) => tag !== "");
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
 * Runs git, GitHub's CLI and npm from their absolute paths, and reads files
 * from the folder it runs in.
 *
 * decisions/027-release-tool.md
 */
export const defaultDeps: Deps = {
  ...planDeps,
  gh: runGh,
  npm: runNpm,
  readFile: (path) => {
    try {
      return readFileSync(path, "utf8");
    } catch {
      return null;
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
