/**
 * Reads what Sourcery said about a pull request's head, and prints whether it
 * is enough to hand it to a human. GitHub's CLI is passed in, so the tests
 * need none.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/061-plugin-anywhere.md
 * decisions/068-risk-rated-commits.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import { runGh } from "../shared/programs.ts";
import { type Gh, ghJson, ghText, graphql, printable, repositoryOf } from "./github.ts";
import {
  COMPARISON_FILE_LIMIT,
  dismissedFull,
  headReview,
  isDocumentation,
  type Judged,
  lastFullReview,
  type Review,
  ratingsFrom,
  type Since,
  SOURCERY_APP,
  SOURCERY_LOGIN,
  verdict,
} from "./sourcery-plan.ts";

/**
 * How to run the command.
 *
 * decisions/053-plugin.md
 */
export const USAGE = "Usage: node sourcery.ts <pull request>";

/**
 * Every item of a paged list, one JSON value a line, as `--jq '.[]'` prints it.
 *
 * decisions/053-plugin.md
 */
function lines(gh: Gh, path: string, jq: string): unknown[] {
  return ghText(gh, ["api", "--paginate", path, "--jq", jq])
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as unknown);
}

/**
 * A commit id as a path segment; an answer that is not one must not choose the
 * next request.
 *
 * decisions/053-plugin.md
 */
function commitId(text: string): string {
  if (!/^[0-9a-f]{40}$/.test(text))
    throw new Error(`GitHub named a commit that is not one: ${text}`);
  return text;
}

/**
 * Sourcery's threads that are neither resolved nor answered by anyone else.
 *
 * decisions/053-plugin.md
 */
const THREADS_QUERY = `query($owner: String!, $name: String!, $number: Int!, $after: String) {
  repository(owner: $owner, name: $name) {
    pullRequest(number: $number) {
      reviewThreads(first: 100, after: $after) {
        pageInfo { hasNextPage endCursor }
        nodes { isResolved comments(first: 50) { pageInfo { hasNextPage } nodes { author { login } } } }
      }
    }
  }
}`;

/**
 * Reads everything the verdict is made from.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/068-risk-rated-commits.md
 */
export function judge(gh: Gh, repository: string, pull: number): Judged {
  const base = `repos/${repository}`;
  const head = commitId(ghText(gh, ["api", `${base}/pulls/${pull}`, "--jq", ".head.sha"]).trim());
  type ApiReview = {
    user: { login: string } | null;
    commit_id: string;
    state: string;
    body: string | null;
    submitted_at: string;
  };
  const reviews: Review[] = (lines(gh, `${base}/pulls/${pull}/reviews`, ".[]") as ApiReview[]).map(
    (row) => ({
      author: row.user?.login ?? "",
      commit: row.commit_id,
      body: row.body ?? "",
      submittedAt: row.submitted_at,
      dismissed: row.state === "DISMISSED",
    })
  );
  type ApiRun = { id: number; app: { slug: string } | null; conclusion: string | null };
  const runs = lines(gh, `${base}/commits/${head}/check-runs`, ".check_runs[]") as ApiRun[];
  const check = runs.filter((run) => run.app?.slug === SOURCERY_APP).sort((a, b) => b.id - a.id)[0];
  const kind = headReview(reviews, head) ?? "nothing";
  const reviewed = lastFullReview(reviews, head);
  let since: Since | undefined;
  if (kind !== "full" && reviewed !== undefined) {
    // With a paging parameter, GitHub lists the comparison's files whole, up to its limit.
    const compare = `${base}/compare/${commitId(reviewed)}...${head}?per_page=1`;
    const {
      status,
      files = [],
      total_commits: total,
    } = ghJson(gh, ["api", compare]) as {
      status: string;
      files?: { filename: string; previous_filename?: string }[];
      total_commits: number;
    };
    since = {
      commit: reviewed,
      ahead: status === "ahead",
      // No file listed for commits that are there is a list not read, not no change.
      complete: files.length < COMPARISON_FILE_LIMIT && (files.length > 0 || total === 0),
      // A renamed file is judged by its old path too: code renamed to Markdown is still code.
      paths: files
        .flatMap((file) => [file.previous_filename ?? [], file.filename].flat())
        .map(printable),
    };
    const documentation = since.paths.length > 0 && since.paths.every(isDocumentation);
    if (since.ahead && since.complete && !documentation) {
      Object.assign(since, rated(gh, base, pull, `${commitId(reviewed)}...${head}`, total));
    }
  }
  const unanswered = unansweredThreads(gh, repository, pull);
  // A push while the verdict was read would have it judge a head no longer there.
  if (ghText(gh, ["api", `${base}/pulls/${pull}`, "--jq", ".head.sha"]).trim() !== head) {
    throw new Error("the pull request's head moved while it was read; run it again");
  }
  return {
    pull,
    head,
    kind,
    check: check === undefined ? undefined : check.conclusion,
    dismissed: dismissedFull(reviews, head),
    since,
    unanswered,
  };
}

/**
 * The commits of `range` and their ratings in the pull request author's
 * comments, read only when more than documentation changed.
 *
 * decisions/068-risk-rated-commits.md
 */
function rated(
  gh: Gh,
  base: string,
  pull: number,
  range: string,
  total: number
): Pick<Since, "commits" | "ratings" | "unread"> {
  // In pages of a fixed size, since GitHub's unpaged answer is a window of its own.
  const path = `${base}/compare/${range}?per_page=100`;
  const listed = lines(gh, path, ".commits[] | [.sha, (.parents | length)] | tojson") as [
    string,
    number,
  ][];
  const ids = [...new Set(listed.map(([sha]) => sha))].map(commitId);
  const none = (unread: string) => ({ commits: ids, ratings: {}, unread });
  // A merge, of the base branch or any other, brings commits nobody here rates.
  if (listed.some(([, parents]) => parents > 1)) return none("a merge came after the full review");
  // GitHub lists at most 250 commits of a comparison; one not listed is one not rated.
  if (ids.length !== total) {
    return none(`GitHub listed ${ids.length} of the ${total} commits since the full review`);
  }
  const login = ["--jq", '.user.login // ""'];
  const author = ghText(gh, ["api", `${base}/pulls/${pull}`, ...login]).trim();
  // A login from GitHub chooses the next request only if it is one.
  if (!/^[A-Za-z0-9-]+(?:\[bot\])?$/.test(author)) return none("GitHub named no author's login");
  // An author who cannot write, such as a fork's, rates nothing; a permission not read counts as none.
  const permission = gh([
    "api",
    `${base}/collaborators/${author}/permission`,
    "--jq",
    ".permission",
  ]);
  if (!permission.ok || !["admin", "maintain", "write"].includes(permission.stdout.trim())) {
    const why = permission.ok
      ? "cannot write to the repository"
      : "has a permission GitHub did not say";
    return none(`the author, ${printable(author)}, ${why}`);
  }
  type ApiComment = { user: { login: string } | null; body: string | null };
  const comments = (lines(gh, `${base}/issues/${pull}/comments`, ".[]") as ApiComment[]).map(
    (row) => ({ author: row.user?.login ?? "", body: row.body ?? "" })
  );
  return { commits: ids, ratings: ratingsFrom(comments, author, ids) };
}

/**
 * How many unresolved threads on pull request `pull` have no comment but
 * Sourcery's, every page of threads read; an unresolved thread with more
 * replies than one read holds is refused, never counted as answered.
 *
 * decisions/053-plugin.md
 */
function unansweredThreads(gh: Gh, repository: string, pull: number): number {
  const [owner, name] = repository.split("/") as [string, string];
  type Page<T> = { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: T[] };
  type Thread = { isResolved: boolean; comments: Page<{ author: { login: string } | null }> };
  const threads: Thread[] = [];
  let after: string | null = null;
  do {
    const variables: Record<string, string | number> = { owner, name, number: pull };
    if (after !== null) variables.after = after;
    const page: Page<Thread> = (
      graphql(gh, THREADS_QUERY, variables) as {
        repository: { pullRequest: { reviewThreads: Page<Thread> } };
      }
    ).repository.pullRequest.reviewThreads;
    threads.push(...page.nodes);
    const { hasNextPage, endCursor } = page.pageInfo;
    if (hasNextPage && endCursor === null) {
      throw new Error("GitHub said more threads follow but not where; read them on GitHub");
    }
    after = hasNextPage ? endCursor : null;
  } while (after !== null);
  const open = threads.filter((thread) => !thread.isResolved);
  if (open.some((thread) => thread.comments.pageInfo.hasNextPage)) {
    throw new Error("an unresolved thread has more replies than one read holds; read it on GitHub");
  }
  // GitHub names an app's login without its `[bot]` in GraphQL.
  const isSourcery = (login: string | undefined) =>
    login === SOURCERY_LOGIN || `${login}[bot]` === SOURCERY_LOGIN;
  return open.filter((thread) =>
    thread.comments.nodes.every((comment) => isSourcery(comment.author?.login))
  ).length;
}

/**
 * Whether Sourcery reviews the repository: its `.sourcery.yaml` on the branch
 * the pull request goes into, never on the pull request itself, or a run or
 * review of Sourcery's on it. Where it does, a silent Sourcery is no pass.
 *
 * decisions/061-plugin-anywhere.md
 */
export function reviewedBySourcery(gh: Gh, repository: string, pull: number): boolean {
  const base = `repos/${repository}`;
  // The base branch's name, so the file is read at its tip, not where the pull request last synced.
  const [into, baseSha, headSha] = ghJson(gh, [
    "api",
    `${base}/pulls/${pull}`,
    "--jq",
    "[.base.ref, .base.sha, .head.sha]",
  ]) as [string, string, string];
  const settings = (ref: string) =>
    gh(["api", `${base}/contents/.sourcery.yaml?ref=${encodeURIComponent(ref)}`, "--silent"]);
  let ran = settings(into);
  // A base branch deleted or renamed since: its last commit the pull request knows.
  if (!ran.ok && ran.stderr.includes("No commit found")) ran = settings(commitId(baseSha));
  if (ran.ok) return true;
  // Neither the base branch nor its commit can be read: a gone base says nothing of the file.
  if (ran.stderr.includes("No commit found")) {
    throw new Error("the branch the pull request goes into, and its base commit, are gone");
  }
  // The plugin's token reads the code, as start-work fetches it, so a 404 is the file missing.
  if (!ran.stderr.includes("HTTP 404")) throw new Error(`gh api failed: ${ran.stderr.trim()}`);
  // Read once: open-pr asks only when every check on the head has finished, and Sourcery's
  // check is on the head from the push wherever Sourcery is installed.
  const ranHere = (
    lines(gh, `${base}/commits/${commitId(headSha)}/check-runs`, ".check_runs[]") as {
      app: { slug: string } | null;
    }[]
  ).some((run) => run.app?.slug === SOURCERY_APP);
  const reviewed = (
    lines(gh, `${base}/pulls/${pull}/reviews`, ".[]") as {
      user: { login: string } | null;
    }[]
  ).some((review) => review.user?.login === SOURCERY_LOGIN);
  return ranHere || reviewed;
}

/**
 * The command: arguments in, the verdict printed, an exit code out.
 *
 * decisions/053-plugin.md
 * decisions/061-plugin-anywhere.md
 */
export function runCommand(argv: readonly string[], gh: Gh, output: Output): number {
  const [pull = "", ...rest] = argv.slice(2);
  if (!/^[1-9]\d*$/.test(pull) || rest.length > 0) {
    output.err(USAGE);
    return 1;
  }
  try {
    const repository = repositoryOf(gh);
    if (!reviewedBySourcery(gh, repository, Number(pull))) {
      output.out(
        `#${pull}: no .sourcery.yaml on the branch it goes into, and no run or review of Sourcery's on it, so Sourcery does not review the repository.`
      );
      output.out(
        "Nothing of Sourcery's to wait for: hand off on the author's review and the checks."
      );
      return 0;
    }
    const { passed, lines: printed } = verdict(judge(gh, repository, Number(pull)));
    for (const line of printed) (passed ? output.out : output.err)(line);
    return passed ? 0 : 1;
  } catch (error) {
    output.err(`Could not read Sourcery's review: ${(error as Error).message}`);
    return 1;
  }
}

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/053-plugin.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, runGh, processOutput()));
}
