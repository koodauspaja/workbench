/**
 * Opens the release pull request, or rebuilds the open one: fetches the branch
 * releases are made from, plans each part there, commits the new versions and
 * changelog entries on the tool's own branch without touching the working
 * tree, and opens the pull request with GitHub's CLI; in CI, checks that it
 * still holds what that branch plans. git and the CLI are passed in, so the
 * tests need neither.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { rmSync } from "node:fs";
import { type Output, processOutput } from "../shared/command.ts";
import type { Ran } from "../shared/process.ts";
import { runGh } from "../shared/programs.ts";
import { addEntry, changelogEntry, changeOf, isReleaseVersion } from "./changelog-plan.ts";
import { type PartPlan, parseManifest, report, tagPrefixOf } from "./next-version-plan.ts";
import {
  type Git,
  gitOutput,
  defaultDeps as nextVersionDeps,
  type Options,
  type Deps as PlanDeps,
  PROMOTED_PRE,
  partCommits,
  planAt,
  promotion,
  readOptions,
  settingsAt,
  showFile,
} from "./next-version-steps.ts";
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
import type { PartSettings, Settings } from "./settings.ts";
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
  const path = part.changelog;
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
 * refuse while a release is unfinished, then print, or open the pull request:
 * from the tool's own commit, rebuilding over changes made by hand only when
 * forced, or, promoted, from the branch itself into the release branch, with
 * nothing committed. Then it is labelled and put on the board, as set.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function openRelease(
  deps: Deps,
  output: Output,
  options: Pick<Options, "pre" | "dryRun" | "force">
): number {
  const { git } = deps;
  const { branch, ref } = fetchBranch(git);
  // The branch's settings say how to open it; the merge's, as the release will read them, plan it.
  const settings = settingsAt(git, ref);
  const { promoteTo } = settings;
  const at = promoteTo === null ? ref : promotion(git, ref, promoteTo);
  const { plans } = planAt(git, at, options.pre, deps.today());
  const promoted = promoteTo !== null;
  if (promoted && options.pre !== null) {
    output.err(`${PROMOTED_PRE.charAt(0).toUpperCase()}${PROMOTED_PRE.slice(1)}.`);
    return 1;
  }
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
  const files = promoted
    ? []
    : releases.flatMap((release) => releaseFiles(git, ref, release, settings.repository));
  // Promoted, the release is the branch itself; committed, a branch of the tool's own.
  const head = promoted ? branch : branchName(branch);
  const base = settings.promoteTo ?? branch;
  const title = releaseTitle(releases);
  const body = releaseBody(releases, promoted);
  if (options.dryRun) {
    output.out(`Would open ${head} into ${base}: ${title}`);
    for (const file of files) output.out(`Would write ${file.path}`);
    return 0;
  }
  const open = openPull(deps, settings.repository, head, base)?.url ?? null;
  // Read before anything is opened, so a board it cannot use leaves no release half filed.
  const board = settings.board === null ? null : boardOf(deps, settings.board);
  const labels = settings.labelsExcept === null ? [] : releaseLabels(deps, settings, releases);
  const pushed =
    promoted ||
    pushRelease(deps, output, { ref, head, open, force: options.force, files, title, body });
  if (!pushed) return 1;
  const pull = { settings, head, base, open, title, body, labels };
  return fileRelease(deps, output, pull, board);
}

/**
 * Commits the release on the tool's own branch and pushes it, replacing the
 * branch as it was read; refuses, answering false, over a changelog edited on
 * the open release by hand unless forced.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
function pushRelease(
  deps: Deps,
  output: Output,
  release: {
    ref: string;
    head: string;
    open: string | null;
    force: boolean;
    files: FileChange[];
    title: string;
    body: string;
  }
): boolean {
  const { git } = deps;
  const { ref, head, open } = release;
  const tip = open === null ? null : fetchTip(git, head);
  const changelogs = settingsAt(git, ref).parts.map((part) => `:(top)${part.changelog}`);
  if (tip !== null && !release.force && editedByHand(git, tip, ref, changelogs)) {
    output.err(
      `${head} holds changes made by hand, which a rebuild drops. Run again with --force, then make them again.`
    );
    return false;
  }
  const commit = commitFiles(deps, ref, release.files, `${release.title}\n\n${release.body}\n`);
  const lease = tip === null ? "--force" : `--force-with-lease=refs/heads/${head}:${tip}`;
  gitOutput(git, ["push", "--quiet", lease, "origin", `${commit}:refs/heads/${head}`]);
  return true;
}

/**
 * Opens the release pull request, or rebuilds the one open, labelled, then
 * puts it on the board, as set.
 *
 * decisions/052-release-apps.md
 */
function fileRelease(
  deps: Deps,
  output: Output,
  pull: {
    settings: Settings;
    head: string;
    base: string;
    open: string | null;
    title: string;
    body: string;
    labels: string[];
  },
  board: ReturnType<typeof boardOf> | null
): number {
  const { settings, head, base, open, labels } = pull;
  const args =
    open === null
      ? ["pr", "create", "--repo", settings.repository, "--base", base, "--head", head]
      : ["pr", "edit", open, "--repo", settings.repository];
  const labelling =
    labels.length === 0 ? [] : [open === null ? "--label" : "--add-label", labels.join(",")];
  const done = deps.gh(
    [...args, ...labelling, "--title", pull.title, "--body-file", "-"],
    pull.body
  );
  if (!done.ok) {
    output.err(
      `${head} is pushed, but its pull request could not be opened: ${done.stderr.trim()}`
    );
    return 1;
  }
  const url = open ?? done.stdout.trim();
  if (board !== null) putOnBoard(deps, board, url);
  output.out(open === null ? `Opened ${url}` : `Rebuilt ${open}`);
  return 0;
}

/**
 * GitHub's CLI's JSON answer to `args`; throws with what it said when it fails.
 *
 * decisions/052-release-apps.md
 */
function ghJson(deps: Pick<Deps, "gh">, args: readonly string[]): unknown {
  const ran = deps.gh(args);
  if (!ran.ok) throw new Error(`gh ${args.slice(0, 2).join(" ")} failed: ${ran.stderr.trim()}`);
  return JSON.parse(ran.stdout);
}

/**
 * The issues and pull requests a number names, and through a pull request the
 * issues it closes, each with its labels.
 *
 * decisions/052-release-apps.md
 */
const LABELS_QUERY = `query($owner: String!, $name: String!, $number: Int!) {
  repository(owner: $owner, name: $name) {
    issueOrPullRequest(number: $number) {
      ... on Issue { labels(first: 100) { nodes { name } } }
      ... on PullRequest { closingIssuesReferences(first: 50) { nodes { labels(first: 100) { nodes { name } } } } }
    }
  }
}`;

/**
 * The labels the release pull request takes: those of the issues its commits
 * name, directly or through a pull request that closes them, the settings'
 * kinds left out. A number that is neither names nothing; any other failure
 * throws, so a release is never labelled from an answer it could not read.
 *
 * decisions/052-release-apps.md
 */
export function releaseLabels(
  deps: Deps,
  settings: Settings,
  releases: readonly Release[]
): string[] {
  const [owner, name] = settings.repository.split("/") as [string, string];
  const numbers = new Set(
    releases.flatMap(({ changes }) =>
      changes.flatMap((change) => [
        ...change.issues,
        ...(change.pull === null ? [] : [change.pull]),
      ])
    )
  );
  const labels = [...numbers].flatMap((number) => {
    const args = ["api", "graphql", "-f", `query=${LABELS_QUERY}`, "-f", `owner=${owner}`];
    const ran = deps.gh([...args, "-f", `name=${name}`, "-F", `number=${number}`]);
    if (!ran.ok && ran.stderr.includes("Could not resolve to an issue or pull request")) return [];
    if (!ran.ok)
      throw new Error(`GitHub could not say what #${number} is labelled: ${ran.stderr.trim()}`);
    type Labelled = { labels: { nodes: { name: string }[] } };
    const found = (
      JSON.parse(ran.stdout) as {
        data: {
          repository: {
            issueOrPullRequest:
              | (Labelled & { closingIssuesReferences?: { nodes: Labelled[] } })
              | null;
          };
        };
      }
    ).data.repository.issueOrPullRequest;
    if (found === null) return [];
    const issues = found.closingIssuesReferences?.nodes ?? [found];
    return issues.flatMap((issue) => issue.labels.nodes.map((label) => label.name));
  });
  const except = new Set(settings.labelsExcept);
  return [...new Set(labels)]
    .filter((label) => !except.has(label))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * The ids of the board the settings name and of its status option; throws when
 * the board has no such status.
 *
 * decisions/052-release-apps.md
 */
export function boardOf(
  deps: Pick<Deps, "gh">,
  board: NonNullable<Settings["board"]>
): { project: string; field: string; option: string } & NonNullable<Settings["board"]> {
  const where = [String(board.number), "--owner", board.owner, "--format", "json"];
  const project = ghJson(deps, ["project", "view", ...where]) as { id: string };
  const { fields } = ghJson(deps, ["project", "field-list", ...where]) as {
    fields: { id: string; name: string; options?: { id: string; name: string }[] }[];
  };
  const status = fields.find((field) => field.name === "Status");
  const option = status?.options?.find((candidate) => candidate.name === board.status);
  if (status === undefined || option === undefined) {
    throw new Error(`the board ${board.owner}/${board.number} has no status ${board.status}`);
  }
  return { ...board, project: project.id, field: status.id, option: option.id };
}

/**
 * Puts the pull request at `url` on the board, in its status.
 *
 * decisions/052-release-apps.md
 */
function putOnBoard(deps: Pick<Deps, "gh">, board: ReturnType<typeof boardOf>, url: string): void {
  const where = [String(board.number), "--owner", board.owner, "--format", "json"];
  const item = ghJson(deps, ["project", "item-add", ...where, "--url", url]) as { id: string };
  const edit = ["--id", item.id, "--project-id", board.project, "--field-id", board.field];
  ghJson(deps, [
    "project",
    "item-edit",
    ...edit,
    "--single-select-option-id",
    board.option,
    "--format",
    "json",
  ]);
}

/**
 * Fetches the branch releases are made from, as the settings at `HEAD` name
 * it, and the one they are promoted into, into their remote-tracking refs
 * whatever the clone's fetch settings, with every tag.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function fetchBranch(git: Git): { branch: string; ref: string } {
  const { branch, promoteTo } = settingsAt(git, "HEAD");
  const ref = `origin/${branch}`;
  const branches = promoteTo === null ? [branch] : [branch, promoteTo];
  const refspecs = branches.map((name) => `+refs/heads/${name}:refs/remotes/origin/${name}`);
  gitOutput(git, ["fetch", "--quiet", "--tags", "origin", ...refspecs]);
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
 * The open release pull request from `head` into `base`, its URL and body, or
 * `null` when there is none; one from a fork's branch of that name is not it.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function openPull(
  deps: Deps,
  repository: string,
  head: string,
  base: string
): { url: string; body: string } | null {
  const fields = ["--state", "open", "--json", "url,body,isCrossRepository"];
  const where = ["--repo", repository, "--head", head, "--base", base];
  const listed = deps.gh(["pr", "list", ...where, ...fields]);
  if (!listed.ok)
    throw new Error(`GitHub could not list the pull requests of ${head}: ${listed.stderr.trim()}`);
  const pulls = JSON.parse(listed.stdout) as (Record<"url" | "body", string> & {
    isCrossRepository?: boolean;
  })[];
  // A fork's branch of the same name is never the release.
  return pulls.find((pull) => pull.isCrossRepository !== true) ?? null;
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
 * decisions/052-release-apps.md
 */
export function checkRelease(deps: Deps, output: Output): number {
  const { git } = deps;
  const { ref } = fetchBranch(git);
  const settings = settingsAt(git, ref);
  if (settings.promoteTo !== null) return checkPromoted(deps, output, settings, ref);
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
      changelog: showFile(git, "HEAD", part.changelog),
    })
  );
  const allowed = new Set(
    plans.flatMap(({ part, status }) =>
      status === "release" ? [part.manifest, part.changelog] : [part.manifest]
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
    problems.push(...manifestProblems(git, ref, part));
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
 * What a release pull request does to a part's manifest that a release never
 * does: add one, or change anything in it but its version.
 *
 * decisions/027-release-tool.md
 */
function manifestProblems(git: Git, ref: string, part: PartSettings): string[] {
  const before = showFile(git, ref, part.manifest);
  const after = showFile(git, "HEAD", part.manifest);
  if (before === null) return after === null ? [] : [`${part.manifest}: a release adds none`];
  if (after === null || before === after) return [];
  const from = parseManifest(part.manifest, before).version;
  const changed = withVersion(before, from, parseManifest(part.manifest, after).version) !== after;
  return changed ? [`${part.manifest}: a release changes only its version`] : [];
}

/**
 * In CI, on a promoted release pull request, whose head is the main branch
 * itself: fails when its body is not the one its merge now gives, so a
 * pull request merged into the main branch while it was open never ships
 * under a version nobody read.
 *
 * decisions/052-release-apps.md
 */
function checkPromoted(deps: Deps, output: Output, settings: Settings, ref: string): number {
  // The merge the body was planned from, of the fetched branches, whatever is checked out.
  const merge = promotion(deps.git, ref, settings.promoteTo as string);
  const { plans } = planAt(deps.git, merge, null, deps.today());
  const releases = plans.filter((plan): plan is Release => plan.status === "release");
  const open = openPull(deps, settings.repository, settings.branch, settings.promoteTo as string);
  if (open?.body.replaceAll("\r\n", "\n").trim() === releaseBody(releases, true).trim()) {
    output.out(`The release matches ${settings.branch}.`);
    return 0;
  }
  output.err(
    `The release pull request's versions and notes are not what ${settings.branch} now plans.`
  );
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
