/**
 * The rule that no checkbox on an issue a pull request closes is both unticked
 * and unexplained. Pure; `issue-boxes-steps.ts` reads the bodies.
 *
 * decisions/021-issue-checkbox-check.md
 */

/**
 * A closing keyword as GitHub reads it: any case, an optional colon, and the
 * issue as `#N` or `owner/repository#N`. Matched anywhere in the body, inside
 * backticks or mid-sentence, as GitHub matches it.
 *
 * decisions/021-issue-checkbox-check.md
 */
const CLOSING_KEYWORD =
  /\b(?:(?:close|resolve)[sd]?|fix(?:e[sd])?):?\s+([\w.-]+\/[\w.-]+)?#(\d+)/gi;

/**
 * A list item that is a checkbox: `- [ ]` or `* [x]`, indented or not.
 *
 * decisions/021-issue-checkbox-check.md
 */
const CHECKBOX = /^\s*[-*]\s+\[([ xX])\]\s?(.*)$/;

/**
 * A fenced code block's delimiter: three or more backticks or tildes, indented
 * by up to three spaces. A checkbox drawn inside a fence is an example.
 *
 * decisions/021-issue-checkbox-check.md
 */
const FENCE = /^ {0,3}(?:`{3,}|~{3,})/;

/**
 * Any other list item, which ends the box above it.
 *
 * decisions/021-issue-checkbox-check.md
 */
const LIST_ITEM = /^\s*[-*]\s/;

/**
 * A heading, which ends the box above it: up to three spaces of indent and a
 * space after the hashes, so `#tag` is ordinary text.
 *
 * decisions/021-issue-checkbox-check.md
 */
const HEADING = /^ {0,3}#{1,6}(?:\s|$)/;

/**
 * A reason, as `CLAUDE.md` writes one: an em dash, then bold. A shape, not a
 * wording, so a reason that never says "not ticked" counts.
 *
 * decisions/021-issue-checkbox-check.md
 */
const REASON = /—\s*\*\*[^*]+\*\*/;

/**
 * An issue a pull request closes: its repository, as `owner/name`, and number.
 *
 * decisions/021-issue-checkbox-check.md
 */
export interface IssueRef {
  repository: string;
  number: number;
}

/**
 * One checkbox: the criterion as written, with its reason if it has one, and
 * whether it is ticked or says why not. A ticked box is always explained.
 *
 * decisions/021-issue-checkbox-check.md
 */
export interface Box {
  text: string;
  ticked: boolean;
  explained: boolean;
}

/**
 * Every issue `pullBody` closes, in the order written and each once; `#N`
 * means `repository`'s own.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function closedIssues(pullBody: string, repository: string): IssueRef[] {
  const found = new Map<string, IssueRef>();
  for (const [, named, number] of pullBody.matchAll(CLOSING_KEYWORD)) {
    const ref = { repository: named ?? repository, number: Number(number) };
    const key = issueName(ref, "").toLowerCase();
    if (!found.has(key)) found.set(key, ref);
  }
  return [...found.values()];
}

/**
 * How an issue is written in a report: `#N` in `repository`, and with its
 * repository otherwise.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function issueName(ref: IssueRef, repository: string): string {
  return ref.repository === repository ? `#${ref.number}` : `${ref.repository}#${ref.number}`;
}

/**
 * The checkboxes in an issue body, each with the lines that continue it: up to
 * the next box, list item, heading, fence or blank line. Boxes inside a fence
 * are examples, and left out.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function boxesIn(issueBody: string): Box[] {
  const boxes: Box[] = [];
  // The box a continuation line belongs to, or null once something closed it.
  let open: Box | null = null;
  let fenced = false;
  for (const line of issueBody.split(/\r?\n/)) {
    if (FENCE.test(line)) {
      fenced = !fenced;
      open = null;
      continue;
    }
    if (fenced) continue;
    const box = CHECKBOX.exec(line);
    if (box !== null) {
      const [, mark, text] = box.map(String);
      const ticked = mark !== " ";
      open = { text: String(text), ticked, explained: ticked || REASON.test(String(text)) };
      boxes.push(open);
    } else if (line.trim() === "" || HEADING.test(line) || LIST_ITEM.test(line)) {
      open = null;
    } else if (open !== null) {
      open.text = `${open.text} ${line.trim()}`;
      open.explained ||= REASON.test(open.text);
    }
  }
  return boxes;
}

/**
 * The boxes in `issueBody` that are neither ticked nor explained.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function bareBoxes(issueBody: string): Box[] {
  return boxesIn(issueBody).filter((box) => !box.explained);
}

/**
 * One issue's bare boxes, ready to report.
 *
 * decisions/021-issue-checkbox-check.md
 */
export interface IssueVerdict {
  issue: IssueRef;
  bare: Box[];
}

/**
 * What to do about a bare box, printed once after the list: what a tick means
 * comes before the request for one.
 *
 * decisions/021-issue-checkbox-check.md
 */
const ADVICE: readonly string[] = [
  "Tick each one it is honest to tick: a box is ticked because its outcome was",
  "verified, not because the code was written. Where a criterion cannot be",
  "ticked honestly, say so on the box, after an em dash and in bold:",
  "",
  "  - [ ] The criterion — **not ticked: why**",
  "",
  "GitHub does not run this check again when the issue is edited: re-run it.",
];

/**
 * The check's answer: every bare box named, under its issue, then the advice;
 * or, when none is bare, what was checked, so a green run still says.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function judge(
  verdicts: readonly IssueVerdict[],
  repository: string
): { passed: boolean; lines: string[] } {
  const failing = verdicts.filter((verdict) => verdict.bare.length > 0);
  if (failing.length > 0) {
    const lines = failing.flatMap(({ issue, bare }) => [
      `${issueName(issue, repository)} has ${countOf(bare.length)} neither ticked nor explained:`,
      ...bare.map((box) => `  - [ ] ${box.text}`),
      "",
    ]);
    return { passed: false, lines: [...lines, ...ADVICE] };
  }
  if (verdicts.length === 0) {
    return {
      passed: true,
      lines: ["This pull request closes no issue, so there are no boxes to check."],
    };
  }
  const names = verdicts.map(({ issue }) => issueName(issue, repository)).join(", ");
  return { passed: true, lines: [`Every checkbox on ${names} is ticked or says why not.`] };
}

/**
 * "a box that is" or "3 boxes that are".
 *
 * decisions/021-issue-checkbox-check.md
 */
function countOf(count: number): string {
  return count === 1 ? "a box that is" : `${count} boxes that are`;
}
