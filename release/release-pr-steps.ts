/**
 * Opens the release pull request: fetches the branch releases are made from,
 * plans each part there, commits the new versions and changelog entries on a
 * branch of their own without touching the working tree, pushes it, and opens
 * the pull request with GitHub's CLI. git and the CLI are passed in, so the
 * tests need neither.
 *
 * decisions/027-release-tool.md
 */

import { rmSync } from "node:fs";
import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { addEntry, changelogEntry, changeOf } from "./changelog-plan.ts";
import { report, tagPrefixOf } from "./next-version-plan.ts";
import {
  type Git,
  gitOutput,
  defaultDeps as nextVersionDeps,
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
  type Release,
  releaseBody,
  releaseTitle,
  unfinished,
  withVersion,
} from "./release-pr-plan.ts";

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
export const USAGE = "Usage: koodauspaja-release-pr [--dry-run] [--pre <id>]";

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
    for (const version of release.earlier) {
      const tag = `${prefix}${version}`;
      const changes = partCommits(git, previous, tag, part).map(changeOf);
      const date = gitOutput(git, ["log", "-1", "--format=%cs", "--end-of-options", tag]).trim();
      changelog = addEntry(
        changelog,
        changelogEntry(version, date, changes, repository),
        manifest.name
      );
      previous = tag;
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
 * index, through an index of its own, and answers the new commit's id.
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
  const index = gitOutput(git, ["rev-parse", "--git-path", "koodauspaja-release.index"]).trim();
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
    return gitOutput(git, ["commit-tree", tree, "-p", parent, "-F", "-"], message).trim();
  } finally {
    deps.removeFile(index);
  }
}

/**
 * The whole command once the options are read: plan at the fetched branch,
 * refuse while a release is unfinished, then print, or commit, push and open
 * the pull request.
 *
 * decisions/027-release-tool.md
 */
export function openRelease(
  deps: Deps,
  output: Output,
  pre: string | null,
  dryRun: boolean
): number {
  const { git } = deps;
  const { branch } = settingsAt(git, "HEAD");
  gitOutput(git, ["fetch", "--quiet", "--tags", "origin", branch]);
  const ref = `origin/${branch}`;
  const { settings, plans } = planAt(git, ref, pre, deps.today());
  for (const line of report(plans)) output.out(line);
  const waiting = unfinished(plans);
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
  const head = branchName(releases);
  const title = releaseTitle(releases);
  const body = releaseBody(releases);
  if (dryRun) {
    output.out(`Would open ${head}: ${title}`);
    for (const file of files) output.out(`Would write ${file.path}`);
    return 0;
  }
  const commit = commitFiles(deps, ref, files, `${title}\n\n${body}\n`);
  gitOutput(git, ["push", "--quiet", "origin", `${commit}:refs/heads/${head}`]);
  const opened = deps.gh(
    [
      "pr",
      "create",
      "--repo",
      settings.repository,
      "--base",
      branch,
      "--head",
      head,
      "--title",
      title,
      "--body-file",
      "-",
    ],
    body
  );
  if (!opened.ok) {
    output.err(
      `${head} is pushed, but its pull request could not be opened: ${opened.stderr.trim()}`
    );
    return 1;
  }
  output.out(`Opened ${opened.stdout.trim()}`);
  return 0;
}

/**
 * The command: arguments in, an exit code out.
 *
 * decisions/027-release-tool.md
 */
export function runCommand(argv: readonly string[], deps: Deps, output: Output): number {
  const options = readOptions(argv.slice(2));
  if (options === null || options.json || options.ref !== "HEAD") {
    output.err(USAGE);
    return 1;
  }
  try {
    return openRelease(deps, output, options.pre, options.dryRun);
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
