/**
 * Whether Sourcery's review of a pull request's head is enough to hand it to a
 * human, and the verdict as a person reads it. Pure: the steps read GitHub.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/068-risk-rated-commits.md
 * decisions/093-unread-ratings-list.md
 * decisions/095-dot-folder-workflows.md
 */

/**
 * Sourcery's login on a review, and its app on a check-run.
 *
 * decisions/053-plugin.md
 */
export const SOURCERY_LOGIN = "sourcery-ai[bot]";
export const SOURCERY_APP = "sourcery-ai";

/**
 * GitHub lists at most this many files in one comparison, and says nothing
 * when it stops.
 *
 * decisions/053-plugin.md
 */
export const COMPARISON_FILE_LIMIT = 300;

/**
 * A review as GitHub lists it.
 *
 * decisions/053-plugin.md
 */
export interface Review {
  author: string;
  commit: string;
  body: string;
  submittedAt: string;
  dismissed: boolean;
}

/**
 * What a Sourcery review is, read from how its body starts: nothing else on a
 * review tells a full review from the quick check after a push.
 *
 * decisions/053-plugin.md
 */
export type ReviewKind = "full" | "quick" | "budget" | "skip";

/**
 * The shapes a Sourcery review's body starts with. A quick check that finds
 * the pull request short of its linked issues says only that, with the gaps
 * as threads.
 *
 * decisions/053-plugin.md
 */
const SHAPES: [ReviewKind, RegExp][] = [
  ["full", /^Hey - I['’]ve (?:reviewed|found)\b/],
  ["quick", /^### Sourcery assessment\s+\*\*Approved\.\*\*$/],
  ["quick", /^New gaps against the \[linked issues\]\(/],
  ["budget", /^Sorry\b.*\bhas used its review budget\b/],
  ["skip", /^(?:\*\*)?Sorry\b/],
];

/**
 * The kind of a review's body, or `undefined` for a shape none matches.
 *
 * decisions/053-plugin.md
 */
export function reviewKind(body: string): ReviewKind | undefined {
  return SHAPES.find(([, shape]) => shape.test(body.trim()))?.[0];
}

/**
 * What Sourcery wrote about `commit`, oldest first; a reply in a thread and
 * an empty body say nothing about the code.
 *
 * decisions/053-plugin.md
 */
function written(reviews: readonly Review[], commit: string): Review[] {
  return reviews
    .filter((review) => review.author === SOURCERY_LOGIN && review.commit === commit)
    .filter((review) => review.body.trim() !== "")
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt));
}

/**
 * What Sourcery's standing reviews say about `head`: a full review if there
 * is one, otherwise the latest; throws on a body in no known shape, which a
 * changed Sourcery would write.
 *
 * decisions/053-plugin.md
 */
export function headReview(reviews: readonly Review[], head: string): ReviewKind | undefined {
  const standing = written(reviews, head).filter((review) => !review.dismissed);
  const unknown = standing.find((review) => reviewKind(review.body) === undefined);
  if (unknown !== undefined) {
    throw new Error(
      `Sourcery's review is in no known shape: ${unknown.body.trim().split("\n")[0]}`
    );
  }
  const kinds = standing.map((review) => reviewKind(review.body));
  return kinds.includes("full") ? "full" : kinds.at(-1);
}

/**
 * Whether a full review of the head was dismissed: on the head, a person's
 * doing, so it does not count.
 *
 * decisions/053-plugin.md
 */
export function dismissedFull(reviews: readonly Review[], head: string): boolean {
  return written(reviews, head).some(
    (review) => review.dismissed && reviewKind(review.body) === "full"
  );
}

/**
 * The commit other than `head` Sourcery last reviewed in full; a push
 * dismisses the reviews before it, so dismissed ones count here.
 *
 * decisions/053-plugin.md
 */
export function lastFullReview(reviews: readonly Review[], head: string): string | undefined {
  return reviews
    .filter((review) => review.author === SOURCERY_LOGIN && review.commit !== head)
    .filter((review) => reviewKind(review.body) === "full")
    .sort((a, b) => a.submittedAt.localeCompare(b.submittedAt))
    .at(-1)?.commit;
}

/**
 * Whether a changed file is documentation: a `README` or `CHANGELOG`, or
 * Markdown under the repository's own `docs/` or `decisions/`. Never inside a
 * test folder, a dot-folder such as `.github/` or `.claude/`, or a folder a
 * plugin loads as instructions, and never `CLAUDE` or `AGENTS` instructions:
 * any other Markdown says what a tool does or what may merge, so it is code.
 *
 * decisions/053-plugin.md
 * decisions/057-plugin-tightening.md
 * decisions/068-risk-rated-commits.md
 */
export function isDocumentation(path: string): boolean {
  const folders = path.split("/");
  const name = folders.pop() as string;
  if (!/\.md$/i.test(name) || /^(?:CLAUDE|AGENTS|SKILL)/i.test(name)) return false;
  if (folders.some((folder) => instructions(folder) || isTests(folder))) return false;
  return /^(?:README|CHANGELOG)/i.test(name) || ["docs", "decisions"].includes(folders[0] ?? "");
}

/**
 * A folder of instructions: a dot-folder such as `.github/` or `.claude/`, or
 * one a plugin loads every file of as instructions, a skill's, a command's,
 * an agent's, an output style's or a hook's.
 *
 * decisions/068-risk-rated-commits.md
 */
function instructions(folder: string): boolean {
  return folder.startsWith(".") || /^(?:skills|commands|agents|output-styles|hooks)$/i.test(folder);
}

/**
 * A folder of tests, by the names projects give one.
 *
 * decisions/053-plugin.md
 * decisions/068-risk-rated-commits.md
 */
function isTests(folder: string): boolean {
  return /^(?:__tests?__|tests?|specs?)$/i.test(folder);
}

/**
 * Whether a changed file is one a rating may judge: source or a test in
 * TypeScript or JavaScript, in a folder, none of instructions, and not named
 * as a tool's configuration. A file at the repository's top is configuration,
 * whatever its name; anything else a rating does not judge, a file in a
 * dot-folder such as a GitHub workflow, a dot-file or instructions among them,
 * needs a full review, however its commit is rated.
 *
 * decisions/068-risk-rated-commits.md
 * decisions/093-unread-ratings-list.md
 * decisions/095-dot-folder-workflows.md
 */
export function isRatable(path: string): boolean {
  const folders = path.split("/");
  const name = folders.pop() as string;
  if (folders.length === 0 || name.startsWith(".") || !/\.(?:[cm]?[jt]sx?)$/i.test(name))
    return false;
  return !/\.(?:config|conf)\./i.test(name) && !folders.some(instructions);
}

/**
 * A commit's risk, as the author rates it after the first full review.
 *
 * decisions/068-risk-rated-commits.md
 */
export type Risk = "low" | "high";

/**
 * A low rating, the one form that counts: `Risk: low for <full commit id>: why`.
 *
 * decisions/068-risk-rated-commits.md
 */
const LOW = /^Risk: low for ([0-9a-f]{40}): \S/;

/**
 * Each of `commits`' rating in the comments of `author`, the pull request's, as
 * they stand: low only when every line naming it, by its first seven
 * characters, as git shortens ids, wherever they stand, rates it low exactly
 * and names it nowhere else; any other mention, a high rating however written
 * among them, makes it high. Nobody else's counts; the steps give no ratings
 * at all when the author cannot write.
 *
 * decisions/068-risk-rated-commits.md
 * decisions/093-unread-ratings-list.md
 */
export function ratingsFrom(
  comments: readonly { author: string; body: string }[],
  author: string,
  commits: readonly string[]
): Record<string, Risk> {
  const lines = comments
    .filter((each) => each.author === author)
    .flatMap((each) => each.body.split("\n"));
  const names = (line: string, commit: string) => line.toLowerCase().includes(commit.slice(0, 7));
  const ratings: Record<string, Risk> = {};
  for (const commit of commits) {
    const low = (line: string) => LOW.exec(line)?.[1] === commit;
    const named = lines.filter((line) => names(line, commit));
    if (named.length === 0) continue;
    ratings[commit] = named.every((line) => low(line) && !names(line.replace(commit, ""), commit))
      ? "low"
      : "high";
  }
  return ratings;
}

/**
 * What changed since the last full review: whether the head is ahead of it,
 * whether GitHub listed every file, the files, and, when not all documentation,
 * the commits and their author's ratings.
 *
 * decisions/053-plugin.md
 * decisions/068-risk-rated-commits.md
 */
export interface Since {
  commit: string;
  ahead: boolean;
  complete: boolean;
  paths: string[];
  commits?: string[];
  ratings?: Record<string, Risk>;
  /** Why no rating was read, when none was. */
  unread?: string;
}

/**
 * Everything the verdict is made from.
 *
 * decisions/053-plugin.md
 */
export interface Judged {
  pull: number;
  head: string;
  kind: ReviewKind | "nothing";
  /** The conclusion of Sourcery's latest check-run at the head, `null` while it runs. */
  check: string | null | undefined;
  dismissed: boolean;
  since: Since | undefined;
  /** How many of Sourcery's threads have no answer and are not resolved. */
  unanswered: number;
}

/**
 * Whether the review is enough. The quick check, or silence beside a green
 * check-run, stands in for a full review only over documentation alone, or
 * commits all rated low, since one the head is ahead of.
 *
 * decisions/053-plugin.md
 * decisions/068-risk-rated-commits.md
 */
export function enough(judged: Judged): boolean {
  if (judged.unanswered > 0) return false;
  if (judged.kind === "full") return true;
  if (judged.kind === "budget" || judged.kind === "skip") return false;
  if (judged.kind === "nothing" && (judged.check !== "success" || judged.dismissed)) return false;
  const since = judged.since;
  if (since?.ahead !== true || !since.complete) return false;
  // No file changed at all, as when code was changed and changed back, is not documentation.
  if (since.paths.length > 0 && since.paths.every(isDocumentation)) return true;
  if (!since.paths.every((path) => isDocumentation(path) || isRatable(path))) return false;
  const { commits = [], ratings = {} } = since;
  return commits.length > 0 && commits.every((commit) => ratings[commit] === "low");
}

/**
 * What a changed file is, as the verdict reads it: documentation, code a
 * rating may judge, or a file only a full review passes.
 *
 * decisions/068-risk-rated-commits.md
 */
function kindOf(path: string): string {
  if (isDocumentation(path)) return "documentation";
  return isRatable(path) ? "code" : "code for a full review";
}

/**
 * What changed since the last full review, and each commit's rating, as lines
 * a person reads.
 *
 * decisions/053-plugin.md
 * decisions/068-risk-rated-commits.md
 * decisions/093-unread-ratings-list.md
 */
function changedLines(judged: Judged): string[] {
  const { since } = judged;
  if (since === undefined) {
    return judged.kind === "full" ? [] : ["No full review came before it."];
  }
  const rebased = since.ahead ? "" : ", rebased since";
  const more = since.complete ? "" : ", and possibly more";
  // When the ratings were not read, list no commit: one shown as not rated
  // would ask for a rating, which changes nothing until they are.
  const rated = since.unread === undefined ? since.commits : undefined;
  return [
    `Changed since the full review of ${since.commit.slice(0, 7)}${rebased}${more}:`,
    ...since.paths.map((path) => `  ${kindOf(path)}: ${path}`),
    ...(since.unread === undefined ? [] : [`Ratings not read: ${since.unread}.`]),
    ...(rated === undefined ? [] : ["Commits since, as their author rated them:"]),
    ...(rated ?? []).map(
      (commit) => `  ${since.ratings?.[commit] ?? "not rated"}: ${commit.slice(0, 7)}`
    ),
  ];
}

/**
 * The verdict as lines a person reads, and whether it passes.
 *
 * decisions/053-plugin.md
 */
export function verdict(judged: Judged): { passed: boolean; lines: string[] } {
  const passed = enough(judged);
  const changed = changedLines(judged);
  const review = judged.kind === "nothing" ? "no review" : `${judged.kind} review`;
  return {
    passed,
    lines: [
      `#${judged.pull} at ${judged.head.slice(0, 7)}: ${review}.`,
      `Check-run: ${judged.check === undefined ? "none" : (judged.check ?? "running")}.`,
      ...(judged.dismissed
        ? ["A full review of this head was dismissed, and does not count."]
        : []),
      ...changed,
      ...(judged.unanswered > 0
        ? [`${judged.unanswered} of Sourcery's threads are unanswered.`]
        : []),
      passed
        ? "Enough to hand off."
        : "Not enough to hand off: it needs a full review, or every commit since one rated low, and every thread answered.",
    ],
  };
}
