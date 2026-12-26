/**
 * Opens the release pull request, or rebuilds the open one: fetches the branch
 * releases are made from, plans each part there, commits the new versions and
 * changelog entries on the tool's own branch without touching the working
 * tree, and opens the pull request with GitHub's CLI; in CI, checks that it
 * still holds what that branch plans. git and the CLI are passed in, so the
 * tests need neither.
 *
 * decisions/027-release-tool.md
 */

import { rmSync } from "node:fs";
import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { addEntry, changelogEntry, changeOf, isReleaseVersion } from "./changelog-plan.ts";
import { type PartPlan, parseManifest, report, tagPrefixOf } from "./next-version-plan.ts";
import {
  type Git,
  gitOutput,
  defaultDeps as nextVersionDeps,
  type Options,
  type Deps as PlanDeps,
  partCommits,
  planAt,
  readOptions,
  settingsAt,
  showFile,
} from "./next-version-steps.ts";
import { runGh } from "./programs.ts";
import {
  branchName,
  type Proposed,
  type Release,
  releaseBody,
  releaseTitle,
  staleness,
  unfinished,
  withVersion,
} from "./release-pr-plan.ts";
import { hasRelease } from "./release-steps.ts";
import { parseVersion } from "./version.ts";

/**
 * What the command reads and runs through, passed in for the tests.
 *
 * decisions/027-release-tool.md
 */
export interface Deps extends PlanDeps {
  /** GitHub's CLI, answering what it printed. */
  gh: (args: readonly string[], input?: string) => Ran;
  /** Removes a file, if it is there. */
  removeFile: (path: string) => void;
}

/**
 * How to run the command.
 *
 * decisions/027-release-tool.md
 */
export const USAGE = "Usage: koodauspaja-release-pr [--dry-run] [--pre <id>] [--force] | --check";

/**
 * Where the release commit's message names the commit it was planned from and
 * the tree it wrote, kept when the branch is updated.
 *
 * decisions/027-release-tool.md
 */
const TRAILER = "Koodauspaja-Release: ";

/**
 * A file the release commit writes, and its new text.
 *
 * decisions/027-release-tool.md
 */
export interface FileChange {
  path: string;
  text: string;
}

/**
 * The files the release commit writes for one part: its manifest with the new
 * version, and its changelog with the new entry, the entries of its earlier
 * releases written first, from the commits each held and dated by its tag,
 * when it has no changelog yet.
 *
 * decisions/027-release-tool.md
 */
export function releaseFiles(
  git: Git,
  ref: string,
  release: Release,
  repository: string
): FileChange[] {
  const { part, manifest } = release;
  const path = `${part.folder}/CHANGELOG.md`;
  let changelog = showFile(git, ref, path);
  if (changelog === null) {
    const prefix = tagPrefixOf(part, manifest);
    let previous: string | null = null;
    let stable: string | null = null;
    for (const version of release.earlier) {
      const tag = `${prefix}${version}`;
      // A release lists what its pre-releases held, as its plan does.
      const pre = parseVersion(version)?.pre[0] !== undefined;
      const changes = partCommits(git, pre ? previous : stable, tag, part).map(changeOf);
      const date = gitOutput(git, ["log", "-1", "--format=%cs", "--end-of-options", tag]).trim();
      changelog = addEntry(
        changelog,
        changelogEntry(version, date, changes, repository),
        manifest.name
      );
      previous = tag;
      if (!pre) stable = tag;
    }
  }
  // Planned from this commit, so the manifest is there.
  const manifestText = showFile(git, ref, part.manifest) as string;
  return [
    { path: part.manifest, text: withVersion(manifestText, manifest.version, release.next) },
    { path, text: addEntry(changelog, release.entry, manifest.name) },
  ];
}

/**
 * Commits `files` on top of `ref` without touching the working tree or its
 * index, through an index of its own, and answers the new commit's id. Its
 * message ends naming `ref`'s commit and its tree.
 *
 * decisions/027-release-tool.md
 */
export function commitFiles(
  deps: Deps,
  ref: string,
  files: readonly FileChange[],
  message: string
): string {
  const { git } = deps;
  const parent = gitOutput(git, [
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${ref}^{commit}`,
  ]).trim();
  const index = gitOutput(git, [
    "rev-parse",
    "--path-format=absolute",
    "--git-path",
    `koodauspaja-release-${process.pid}.index`,
  ]).trim();
  const env = { GIT_INDEX_FILE: index };
  try {
    gitOutput(git, ["read-tree", parent], undefined, env);
    for (const file of files) {
      const blob = gitOutput(git, ["hash-object", "-w", "--stdin"], file.text).trim();
      gitOutput(
        git,
        ["update-index", "--add", "--cacheinfo", `100644,${blob},${file.path}`],
        undefined,
        env
      );
    }
    const tree = gitOutput(git, ["write-tree"], undefined, env).trim();
    return gitOutput(
      git,
      ["commit-tree", tree, "-p", parent, "-F", "-"],
      `${message}\n${TRAILER}${parent} ${tree}\n`
    ).trim();
  } finally {
    deps.removeFile(index);
  }
}

/**
 * The commit the newest release commit in `range` was planned from, and the
 * tree it wrote; `null` when there is none. The range leaves out the branch
 * merged into, where an earlier release's commit may be.
 *
 * decisions/027-release-tool.md
 */
export function releaseCommit(git: Git, range: string): { base: string; tree: string } | null {
  const message = gitOutput(git, ["log", "-1", "--format=%B", `--grep=^${TRAILER}`, range]);
  const found = new RegExp(`^${TRAILER}([0-9a-f]+) ([0-9a-f]+)$`, "m").exec(message);
  return found === null ? null : { base: found[1] as string, tree: found[2] as string };
}

/**
 * The commit `origin`'s branch `head` is at now, fetched.
 *
 * decisions/027-release-tool.md
 */
export function fetchTip(git: Git, head: string): string {
  const ref = `refs/remotes/origin/${head}`;
  gitOutput(git, ["fetch", "--quiet", "origin", `+refs/heads/${head}:${ref}`]);
  return gitOutput(git, ["rev-parse", ref]).trim();
}

/**
 * Whether the open release pull request's branch, at `tip`, holds a changelog,
 * one of `paths`, not as the tool wrote it, however it changed, which
 * rebuilding it would drop. Only changelogs: the check holds a manifest to its
 * version.
 *
 * decisions/027-release-tool.md
 */
export function editedByHand(git: Git, tip: string, ref: string, paths: string[]): boolean {
  const made = releaseCommit(git, `${ref}..${tip}`);
  // A tree the clone lacks was rewritten away, so it cannot be compared.
  if (made === null || !git(["cat-file", "-e", `${made.tree}^{tree}`]).ok) return true;
  return gitOutput(git, ["diff", "--name-only", made.tree, tip, "--", ...paths]).trim() !== "";
}

/**
 * The whole command once the options are read: plan at the fetched branch,
 * refuse while a release is unfinished, then print, or commit, push and open
 * the pull request, rebuilding over changes made by hand only when forced.
 *
 * decisions/027-release-tool.md
 */
export function openRelease(
  deps: Deps,
  output: Output,
  options: Pick<Options, "pre" | "dryRun" | "force">
): number {
  const { git } = deps;
  const { branch, ref } = fetchBranch(git);
  const { settings, plans } = planAt(git, ref, options.pre, deps.today());
  for (const line of report(plans)) output.out(line);
  const waiting = [...unfinished(plans), ...withoutRelease(deps, settings.repository, plans)];
  if (waiting.length > 0) {
    output.err(
      `Not released yet: ${waiting.join(", ")}. Let its release finish, or rerun it, before opening the next.`
    );
    return 1;
  }
  const releases = plans.filter((plan): plan is Release => plan.status === "release");
  if (releases.length === 0) {
    output.out("Nothing to release.");
    return 0;
  }
  const files = releases.flatMap((release) => releaseFiles(git, ref, release, settings.repository));
  const head = branchName(branch);
  const title = releaseTitle(releases);
  const body = releaseBody(releases);
  if (options.dryRun) {
    output.out(`Would open ${head}: ${title}`);
    for (const file of files) output.out(`Would write ${file.path}`);
    return 0;
  }
  const open = openPull(deps, settings.repository, head);
  const tip = open === null ? null : fetchTip(git, head);
  const changelogs = settings.parts.map((part) => `:(top)${part.folder}/CHANGELOG.md`);
  if (tip !== null && !options.force && editedByHand(git, tip, ref, changelogs)) {
    output.err(
      `${head} holds changes made by hand, which a rebuild drops. Run again with --force, then make them again.`
    );
    return 1;
  }
  const commit = commitFiles(deps, ref, files, `${title}\n\n${body}\n`);
  // The branch is the tool's own: opening the release again replaces it, as it was read.
  const lease = tip === null ? "--force" : `--force-with-lease=refs/heads/${head}:${tip}`;
  gitOutput(git, ["push", "--quiet", lease, "origin", `${commit}:refs/heads/${head}`]);
  const args =
    open === null
      ? ["pr", "create", "--repo", settings.repository, "--base", branch, "--head", head]
      : ["pr", "edit", open, "--repo", settings.repository];
  const done = deps.gh([...args, "--title", title, "--body-file", "-"], body);
  if (!done.ok) {
    output.err(
      `${head} is pushed, but its pull request could not be opened: ${done.stderr.trim()}`
    );
    return 1;
  }
  output.out(open === null ? `Opened ${done.stdout.trim()}` : `Rebuilt ${open}`);
  return 0;
}

/**
 * Fetches the branch releases are made from, as the settings at `HEAD` name
 * it, into its remote-tracking ref whatever the clone's fetch settings, with
 * every tag.
 *
 * decisions/027-release-tool.md
 */
export function fetchBranch(git: Git): { branch: string; ref: string } {
  const { branch } = settingsAt(git, "HEAD");
  const ref = `origin/${branch}`;
  gitOutput(git, [
    "fetch",
    "--quiet",
    "--tags",
    "origin",
    `+refs/heads/${branch}:refs/remotes/${ref}`,
  ]);
  return { branch, ref };
}

/**
 * The parts whose manifest version is tagged but has no GitHub release yet: a
 * release that stopped after its tag, which the next would leave without one.
 *
 * decisions/027-release-tool.md
 */
export function withoutRelease(
  deps: Deps,
  repository: string,
  plans: readonly PartPlan[]
): string[] {
  return plans.flatMap((plan) => {
    if (plan.status !== "unchanged" && plan.status !== "release") return [];
    if (!isReleaseVersion(plan.manifest.version)) return [];
    const tag = `${tagPrefixOf(plan.part, plan.manifest)}${plan.manifest.version}`;
    return hasRelease(deps, repository, tag)
      ? []
      : [`${plan.manifest.name} ${plan.manifest.version}`];
  });
}

/**
 * The open release pull request of `head`, or `null` when there is none.
 *
 * decisions/027-release-tool.md
 */
export function openPull(deps: Deps, repository: string, head: string): string | null {
  const listed = deps.gh([
    "pr",
    "list",
    "--repo",
    repository,
    "--head",
    head,
    "--state",
    "open",
    "--json",
    "url",
  ]);
  if (!listed.ok)
    throw new Error(`GitHub could not list the pull requests of ${head}: ${listed.stderr.trim()}`);
  const pulls = JSON.parse(listed.stdout) as { url: string }[];
  return pulls[0]?.url ?? null;
}

/**
 * The pre-release identifier a release pull request's versions carry, or
 * `null`; throws when they carry more than one.
 *
 * decisions/027-release-tool.md
 */
function preOf(versions: readonly (string | null)[]): string | null {
  const ids = new Set(
    versions.flatMap((version) => {
      const id = version === null ? undefined : parseVersion(version)?.pre[0];
      return typeof id === "string" ? [id] : [];
    })
  );
  if (ids.size > 1) throw new Error(`the release mixes pre-releases ${[...ids].join(", ")}`);
  return [...ids][0] ?? null;
}

/**
 * In CI, on a release pull request: fails when its versions and changelog
 * entries are not what the branch it merges into now plans, or a part changed
 * there since it was opened, so nothing merged meanwhile ships unlisted; and
 * when it changes anything but changelogs and versions, which no changelog
 * would list. Opening the release again rebuilds it.
 *
 * decisions/027-release-tool.md
 */
export function checkRelease(deps: Deps, output: Output): number {
  const { git } = deps;
  const { ref } = fetchBranch(git);
  const settings = settingsAt(git, ref);
  const versionAt = (commit: string, manifest: string) => {
    const text = showFile(git, commit, manifest);
    return text === null ? null : parseManifest(manifest, text).version;
  };
  // Only the versions it changes: an unchanged part may carry an old pre-release.
  const pre = preOf(
    settings.parts.flatMap((part) => {
      const version = versionAt("HEAD", part.manifest);
      return version === versionAt(ref, part.manifest) ? [] : [version];
    })
  );
  const { plans } = planAt(git, ref, pre, deps.today());
  const problems = staleness(
    plans,
    ({ part }): Proposed => ({
      version: versionAt("HEAD", part.manifest),
      changelog: showFile(git, "HEAD", `${part.folder}/CHANGELOG.md`),
    })
  );
  const allowed = new Set(
    plans.flatMap(({ part, status }) =>
      status === "release" ? [part.manifest, `${part.folder}/CHANGELOG.md`] : [part.manifest]
    )
  );
  const others = gitOutput(git, ["diff", "--no-relative", "--name-only", `${ref}...HEAD`])
    .split("\n")
    .filter((path) => path !== "" && !allowed.has(path));
  if (others.length > 0) {
    problems.push(`It changes ${others.join(", ")}: not a manifest, nor a changelog it releases`);
  }
  // Whatever its subject names, so a commit naming no pull request is caught too.
  const made = releaseCommit(git, `${ref}..HEAD`);
  if (made === null) problems.push("It holds no commit koodauspaja-release-pr made");
  for (const part of settings.parts) {
    if (made !== null && partCommits(git, made.base, ref, part).length > 0)
      problems.push(`${part.folder}: changed on ${ref} since the release was opened`);
    const before = showFile(git, ref, part.manifest);
    const after = showFile(git, "HEAD", part.manifest);
    if (before === null && after !== null) problems.push(`${part.manifest}: a release adds none`);
    if (before === null || after === null || before === after) continue;
    const from = parseManifest(part.manifest, before).version;
    if (withVersion(before, from, parseManifest(part.manifest, after).version) !== after)
      problems.push(`${part.manifest}: a release changes only its version`);
  }
  if (problems.length === 0) {
    output.out(`The release matches ${ref}.`);
    return 0;
  }
  for (const problem of problems) output.err(problem);
  output.err(
    "Run koodauspaja-release-pr again to rebuild the release from the branch as it is now."
  );
  return 1;
}

/**
 * The command: arguments in, an exit code out.
 *
 * decisions/027-release-tool.md
 */
export function runCommand(argv: readonly string[], deps: Deps, output: Output): number {
  const options = readOptions(argv.slice(2));
  if (
    options === null ||
    options.json ||
    options.ref !== "HEAD" ||
    (options.check && (options.dryRun || options.force || options.pre !== null))
  ) {
    output.err(USAGE);
    return 1;
  }
  try {
    if (options.check) return checkRelease(deps, output);
    return openRelease(deps, output, options);
  } catch (error) {
    output.err(`Could not open the release: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * Runs git and GitHub's CLI from their absolute paths.
 *
 * decisions/027-release-tool.md
 */
export const defaultDeps: Deps = {
  ...nextVersionDeps,
  gh: runGh,
  removeFile: (path) => rmSync(path, { force: true }),
};

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/027-release-tool.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, defaultDeps, processOutput()));
}
