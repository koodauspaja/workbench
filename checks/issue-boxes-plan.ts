/**
 * The rule that no checkbox on an issue a pull request closes is both unticked
 * and unexplained. Pure; `issue-boxes-steps.ts` reads the bodies. Markdown is
 * read by a CommonMark parser with GitHub's task lists, so a box is what GitHub
 * draws as one: in any list style, inside a quote, but not inside a fence or an
 * HTML comment.
 *
 * decisions/021-issue-checkbox-check.md
 */

import type { Nodes, Paragraph, Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmTaskListItemFromMarkdown } from "mdast-util-gfm-task-list-item";
import { gfmTaskListItem } from "micromark-extension-gfm-task-list-item";

/**
 * A closing keyword as GitHub reads it: any case, an optional colon, and the
 * issue as `#N` or `owner/repository#N`. Matched anywhere outside an HTML
 * comment, inside backticks or mid-sentence, as GitHub matches it.
 *
 * decisions/021-issue-checkbox-check.md
 */
const CLOSING_KEYWORD =
  /\b(?:(?:close|resolve)[sd]?|fix(?:e[sd])?):?\s+([\w.-]+\/[\w.-]+)?#(\d+)/gi;

/**
 * A list item that is only `[ ]` or `[x]`: GitHub draws it as text, not a box,
 * but it is a template's box left empty, and counts as one.
 *
 * decisions/021-issue-checkbox-check.md
 */
const EMPTY_BOX = /^\[([ xX])\]$/;

/**
 * An HTML comment within raw HTML, up to its `-->` or the HTML's end, `<!-->`
 * and `<!--->` being whole ones: the rest of the HTML, and the text below it,
 * are still read.
 *
 * decisions/021-issue-checkbox-check.md
 */
const COMMENT = /<!--(?:-?>|[\s\S]*?(?:-->|$))/g;

/**
 * A body as a syntax tree, with GitHub's task lists.
 *
 * decisions/021-issue-checkbox-check.md
 */
function parse(body: string): Root {
  return fromMarkdown(body, {
    extensions: [gfmTaskListItem()],
    mdastExtensions: [gfmTaskListItemFromMarkdown()],
  });
}

/**
 * Every node under `node`, itself first, in the order written.
 *
 * decisions/021-issue-checkbox-check.md
 */
function* nodesOf(node: Nodes): Generator<Nodes> {
  yield node;
  if ("children" in node) for (const child of node.children) yield* nodesOf(child);
}

/**
 * The text of `body` a node was parsed from, as one line: a quote's markers and
 * a wrapped line's indent become one space.
 *
 * decisions/021-issue-checkbox-check.md
 */
function sourceOf(node: Nodes, body: string): string {
  const { start, end } = node.position as NonNullable<Nodes["position"]>;
  return body
    .slice(start.offset, end.offset)
    .split("\n")
    .map((line, index) => (index === 0 ? line : line.replace(/^[\s>]+/, "")).trim())
    .filter((line) => line !== "")
    .join(" ");
}

/**
 * Whether `node` is Markdown's bold, `**…**` or `__…__`, alone or as the whole
 * of an italic.
 *
 * decisions/021-issue-checkbox-check.md
 */
function isBold(node: Nodes | undefined): boolean {
  if (node?.type === "emphasis" && node.children.length === 1) return isBold(node.children[0]);
  return node?.type === "strong";
}

/**
 * Whether a paragraph gives a reason, as `CLAUDE.md` writes one: an em dash,
 * then bold, a line break between them or not. A shape, not a wording, so a
 * reason that never says "not ticked" counts; bold holding italics, or held
 * by them, counts too.
 *
 * decisions/021-issue-checkbox-check.md
 */
function givesReason(paragraph: Paragraph): boolean {
  return paragraph.children.some(
    (child, index) =>
      child.type === "text" &&
      child.value.trimEnd().endsWith("—") &&
      isBold(paragraph.children.slice(index + 1).find((next) => next.type !== "break"))
  );
}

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
 * means `repository`'s own. An HTML comment is left out, raw HTML around it
 * kept: GitHub does not show a comment, and acts on no keyword inside one.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function closedIssues(pullBody: string, repository: string): IssueRef[] {
  let shown = pullBody;
  for (const node of nodesOf(parse(pullBody))) {
    if (node.type === "html") {
      const { start, end } = node.position as NonNullable<Nodes["position"]>;
      const html = shown
        .slice(start.offset, end.offset)
        .replaceAll(COMMENT, (comment) => " ".repeat(comment.length));
      shown = `${shown.slice(0, start.offset)}${html}${shown.slice(end.offset)}`;
    }
  }
  const found = new Map<string, IssueRef>();
  for (const [, named, number] of shown.matchAll(CLOSING_KEYWORD)) {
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
 * The checkboxes in an issue body, in the order written: each task list item,
 * with the text of its own paragraphs, and each template box left empty, with
 * the text of any paragraph below it.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function boxesIn(issueBody: string): Box[] {
  const boxes: Box[] = [];
  for (const node of nodesOf(parse(issueBody))) {
    if (node.type !== "listItem") continue;
    const paragraphs = node.children.filter((child) => child.type === "paragraph");
    const text = paragraphs.map((paragraph) => sourceOf(paragraph, issueBody)).join(" ");
    const [first, ...rest] = paragraphs;
    const empty = first === undefined ? null : EMPTY_BOX.exec(sourceOf(first, issueBody));
    if (typeof node.checked === "boolean") {
      boxes.push({
        text,
        ticked: node.checked,
        explained: node.checked || paragraphs.some(givesReason),
      });
    } else if (empty !== null) {
      const ticked = empty[1] !== " ";
      const below = rest.map((paragraph) => sourceOf(paragraph, issueBody)).join(" ");
      boxes.push({ text: below, ticked, explained: ticked || rest.some(givesReason) });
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
