/**
 * Reads what git holds for each part at a commit, and prints each part's next
 * release. git is passed in, so the tests need no repository of their own.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { type Commit, isPreReleaseId, isReleaseCommit } from "./changelog-plan.ts";
import {
  type PartPlan,
  type PartState,
  parseManifest,
  planPart,
  releasedVersions,
  repeatedTagPrefix,
  report,
  tagPrefixOf,
} from "./next-version-plan.ts";
import { runGit, today } from "./programs.ts";
import { type PartSettings, parseSettings, SETTINGS_FILE, type Settings } from "./settings.ts";
import { formatVersion } from "./version.ts";

/**
 * Runs git with arguments, answering what it printed.
 *
 * decisions/027-release-tool.md
 */
export type Git = (args: readonly string[], input?: string, env?: Record<string, string>) => Ran;

/**
 * What the release commands read and run through, passed in for the tests.
 *
 * decisions/027-release-tool.md
 */
export interface Deps {
  git: Git;
  /** Today's date, `YYYY-MM-DD`, for a changelog entry. */
  today: () => string;
}

/**
 * git's output when it succeeded; throws with what git said when not.
 *
 * decisions/027-release-tool.md
 */
export function gitOutput(
  git: Git,
  args: readonly string[],
  input?: string,
  env?: Record<string, string>
): string {
  const ran = git(args, input, env);
  if (!ran.ok) throw new Error(`git ${args[0]} failed: ${ran.stderr.trim()}`);
  return ran.stdout;
}

/**
 * A commit as git log names it: a commit id or a branch-like name, with `~`
 * and `^` after it, never starting with `-` or `.`, so git cannot read it as
 * an option.
 *
 * decisions/027-release-tool.md
 */
export function isRef(ref: string): boolean {
  return /^[\w/][\w./~^-]*$/.test(ref) && !ref.includes("..");
}

/**
 * A file's text at `ref`, or `null` when the commit has no such file; `path`
 * is from the repository's top, whatever folder git runs in.
 *
 * decisions/027-release-tool.md
 */
export function showFile(git: Git, ref: string, path: string): string | null {
  const listed = gitOutput(git, ["ls-tree", "--full-tree", "--name-only", ref, "--", path]);
  if (listed.trim() === "") return null;
  return gitOutput(git, ["show", `${ref}:${path}`]);
}

/**
 * The separator between commits in the log format: a commit body can hold
 * anything a printable separator would be.
 *
 * decisions/027-release-tool.md
 */
const RECORD = "\u001e";

/**
 * The separator between a commit's subject and body in the log format.
 *
 * decisions/027-release-tool.md
 */
const FIELD = "\u001f";

/**
 * The pathspecs of a part's paths, its excluded paths aside, from the
 * repository's top whatever folder git runs in.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function pathspecs(part: PartSettings): string[] {
  return [
    // `.`, the whole repository, is the top itself.
    ...part.paths.map((path) => `:(top)${path === "." ? "" : path}`),
    ...part.exclude.map((path) => `:(top,exclude)${path}`),
  ];
}

/**
 * A part's commits after `from`, or all of them when it is `null`, up to
 * `ref`, oldest first: those that touched its paths, its excluded paths
 * aside. Merge commits are left out by git, whatever their subject says, and
 * the release tool's own commits here.
 *
 * decisions/027-release-tool.md
 */
export function partCommits(
  git: Git,
  from: string | null,
  ref: string,
  part: PartSettings
): Commit[] {
  const range = from === null ? ref : `${from}..${ref}`;
  const log = gitOutput(git, [
    "log",
    "--no-merges",
    "--reverse",
    `--format=%s${FIELD}%b${RECORD}`,
    "--end-of-options",
    range,
    "--",
    ...pathspecs(part),
  ]);
  return log
    .split(RECORD)
    .map((record) => record.replace(/^\n/, ""))
    .filter((record) => record !== "")
    .map((record) => {
      const [subject = "", body = ""] = record.split(FIELD);
      return { subject, body: body.trim() };
    })
    .filter((commit) => !isReleaseCommit(commit));
}

/**
 * Every tag `ref` contains, so a tag on another branch is never a release.
 *
 * decisions/027-release-tool.md
 */
export function mergedTags(git: Git, ref: string): string[] {
  return gitOutput(git, ["tag", "--merged", ref])
    .split("\n")
    .filter((tag) => tag !== "");
}

/**
 * What git holds for one part at `ref`: its manifest there, its releases
 * among `tags`, and its commits since its latest release and since its latest
 * that is no pre-release.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function partState(
  git: Git,
  ref: string,
  part: PartSettings,
  tags: readonly string[]
): PartState {
  const text = showFile(git, ref, part.manifest);
  if (text === null)
    return { part, manifest: null, released: [], sinceLatest: [], sinceStable: [] };
  const fromTags = part.versionFrom === "tags";
  const manifest = parseManifest(part.manifest, text, fromTags);
  const prefix = tagPrefixOf(part, manifest);
  const released = releasedVersions(tags, prefix);
  const latest = released.at(-1);
  if (fromTags && latest !== undefined) manifest.version = formatVersion(latest);
  const stable = released.findLast((version) => version.pre.length === 0);
  const tagOf = (version: typeof latest) =>
    version === undefined ? null : `${prefix}${formatVersion(version)}`;
  const sinceLatest = partCommits(git, tagOf(latest), ref, part);
  const sinceStable = stable === latest ? sinceLatest : partCommits(git, tagOf(stable), ref, part);
  return { part, manifest, released, sinceLatest, sinceStable };
}

/**
 * The settings at `ref`; throws when it has none.
 *
 * decisions/027-release-tool.md
 */
export function settingsAt(git: Git, ref: string): Settings {
  const text = showFile(git, ref, SETTINGS_FILE);
  if (text === null) throw new Error(`${ref} has no ${SETTINGS_FILE}`);
  return parseSettings(text);
}

/**
 * Every part's plan at `ref`, by `settings`, those at `ref` unless given, and,
 * promoted, from the tags of the release branch too.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function planAt(
  git: Git,
  ref: string,
  pre: string | null,
  date: string,
  settings = settingsAt(git, ref)
): { settings: Settings; plans: PartPlan[] } {
  const tags = new Set(mergedTags(git, ref));
  // Promoted, a release is tagged on the release branch's merge, which the main
  // branch never holds; the commits from that tag to `ref` are what is new.
  // Without it, a plan would start from a tag already superseded, so it fails instead.
  const release = `refs/remotes/origin/${settings.promoteTo}`;
  if (settings.promoteTo !== null) {
    if (!git(["rev-parse", "--verify", "--quiet", release]).ok) {
      throw new Error(`no ${release}: fetch the branch releases are promoted into`);
    }
    for (const tag of mergedTags(git, release)) tags.add(tag);
  }
  const states = settings.parts.map((part) => partState(git, ref, part, [...tags]));
  const repeated = repeatedTagPrefix(states);
  if (repeated !== undefined) throw new Error(`two parts are tagged ${repeated}…`);
  const plans = states.map((state) =>
    planPart(state, { pre, date, repository: settings.repository })
  );
  return { settings, plans };
}

/**
 * The merge of `ref` into the release branch, built in git's object store with
 * nothing checked out, so a promoted release is planned from what its merge
 * will hold, the release branch's own commits included.
 *
 * decisions/052-release-apps.md
 */
export function promotion(git: Git, ref: string, promoteTo: string): string {
  const release = `origin/${promoteTo}`;
  const merged = git(["merge-tree", "--write-tree", release, ref]);
  if (!merged.ok) {
    throw new Error(
      `${ref} does not merge into ${release}: ${merged.stderr.trim() || "they conflict"}`
    );
  }
  const tree = merged.stdout.split("\n")[0] as string;
  // Never pushed, so it needs no one's identity, only one git accepts.
  const who = { GIT_AUTHOR_NAME: "promotion", GIT_AUTHOR_EMAIL: "promotion@example.com" };
  const env = {
    ...who,
    GIT_COMMITTER_NAME: who.GIT_AUTHOR_NAME,
    GIT_COMMITTER_EMAIL: who.GIT_AUTHOR_EMAIL,
  };
  const args = ["commit-tree", tree, "-p", release, "-p", ref, "-m", "promotion"];
  return gitOutput(git, args, undefined, env).trim();
}

/**
 * Why a promoted release takes no pre-release.
 *
 * decisions/052-release-apps.md
 */
export const PROMOTED_PRE =
  "a promoted release takes no pre-release: its versions live in tags only it makes";

/**
 * How to run the command.
 *
 * decisions/027-release-tool.md
 */
export const USAGE = "Usage: koodauspaja-next-version [--json] [--pre <id>] [<commit>]";

/**
 * The options the planning commands take: `--pre <id>`; for this one `--json`
 * and the commit to plan from, `HEAD` by default; for the release pull
 * request's, `--dry-run`, `--force` and `--check`.
 *
 * decisions/027-release-tool.md
 */
export interface Options {
  json: boolean;
  pre: string | null;
  ref: string;
  dryRun: boolean;
  force: boolean;
  check: boolean;
}

/**
 * The options in `args`, or `null` when they are not these.
 *
 * decisions/027-release-tool.md
 */
export function readOptions(args: readonly string[]): Options | null {
  const options: Options = {
    json: false,
    pre: null,
    ref: "HEAD",
    dryRun: false,
    force: false,
    check: false,
  };
  let refGiven = false;
  for (let index = 0; index < args.length; index++) {
    const arg = args[index] as string;
    if (arg === "--json") options.json = true;
    else if (arg === "--dry-run") options.dryRun = true;
    else if (arg === "--force") options.force = true;
    else if (arg === "--check") options.check = true;
    else if (arg === "--pre") {
      const id = args[++index];
      if (id === undefined || !isPreReleaseId(id)) return null;
      options.pre = id;
    } else if (!refGiven && isRef(arg)) {
      options.ref = arg;
      refGiven = true;
    } else return null;
  }
  return options;
}

/**
 * The command: arguments in, the plans printed, an exit code out.
 *
 * decisions/027-release-tool.md
 */
export function runCommand(argv: readonly string[], deps: Deps, output: Output): number {
  const options = readOptions(argv.slice(2));
  if (options === null || options.dryRun || options.force || options.check) {
    output.err(USAGE);
    return 1;
  }
  try {
    const settings = settingsAt(deps.git, options.ref);
    const { promoteTo } = settings;
    if (promoteTo !== null && options.pre !== null) throw new Error(PROMOTED_PRE);
    const at = promoteTo === null ? options.ref : promotion(deps.git, options.ref, promoteTo);
    const { plans } = planAt(deps.git, at, options.pre, deps.today(), settings);
    if (options.json) output.out(JSON.stringify(plans, null, 2));
    else for (const line of report(plans)) output.out(line);
    return 0;
  } catch (error) {
    output.err(`Could not plan the release: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * Runs git from its absolute path, and reads today's date in UTC.
 *
 * decisions/027-release-tool.md
 */
export const defaultDeps: Deps = { git: runGit, today };

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/027-release-tool.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, defaultDeps, processOutput()));
}
