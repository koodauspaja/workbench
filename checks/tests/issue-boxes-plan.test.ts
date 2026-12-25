/**
 * The rule that no box on an issue a pull request closes is both unticked and
 * unexplained. The explained shapes are the ones real issues use: a reason
 * after an em dash in bold, sometimes a sentence, sometimes wrapped.
 *
 * decisions/021-issue-checkbox-check.md
 */

import { describe, expect, it } from "vitest";
import { bareBoxes, boxesIn, closedIssues, issueName, judge } from "../issue-boxes-plan.ts";

const HERE = "koodauspaja/workbench";

// The rule's own shape.
const NOT_TICKED =
  "- [ ] The panel renders for a club with no other season — **not ticked: verified by unit test, not on a live page.** See the comment below.";

// A reason that is a sentence, not the words "not ticked".
const SENTENCE =
  "- [ ] Each one has its own issue before any code — **the issues exist; none is started, which is correct.** Left unticked.";

// A reason that wraps onto the next line, as GitHub stores what was typed.
const WRAPPED = [
  "- [ ] The install guide describes both, once it exists — **not done: the guide",
  "  does not exist yet, so there is nothing to describe them in.**",
].join("\n");

describe("closedIssues", () => {
  it("finds every keyword GitHub acts on, in any case and with a colon", () => {
    const body = "Closes #1\nFIXES #2\nResolved: #3\nfix #4\nclose #5\nresolve: #6";
    expect(closedIssues(body, HERE).map((ref) => ref.number)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("finds one inside backticks and mid-sentence, as GitHub does", () => {
    expect(closedIssues("the body said `Closes #158` in passing", HERE)).toEqual([
      { repository: HERE, number: 158 },
    ]);
  });

  it("reads another repository's issue with its repository", () => {
    expect(closedIssues("Fixes koodauspaja/other.repo#100", HERE)).toEqual([
      { repository: "koodauspaja/other.repo", number: 100 },
    ]);
  });

  it("names an issue once, however it is written", () => {
    const body = "Closes #7. Fixes #7. Resolves Koodauspaja/Workbench#7";
    expect(closedIssues(body, HERE)).toEqual([{ repository: HERE, number: 7 }]);
  });

  it.each([
    ["a bare reference", "Part of #9, see also #10"],
    ["an empty body", ""],
    ["the template's unfilled line", "Closes #<!-- issue number -->"],
    ["a keyword inside another word", "encloses #3"],
  ])("finds none in %s", (_case, body) => {
    expect(closedIssues(body, HERE)).toEqual([]);
  });
});

describe("issueName", () => {
  it("writes the repository's own issue as #N, and another's in full", () => {
    expect(issueName({ repository: HERE, number: 3 }, HERE)).toBe("#3");
    expect(issueName({ repository: "a/b", number: 3 }, HERE)).toBe("a/b#3");
  });
});

describe("boxesIn", () => {
  it("reads a ticked box, whichever case the mark is", () => {
    const boxes = boxesIn("- [x] one\n* [X] two");
    expect(boxes.map((box) => [box.text, box.ticked])).toEqual([
      ["one", true],
      ["two", true],
    ]);
  });

  it("reads an unticked box that says nothing as unexplained", () => {
    expect(boxesIn("  - [ ] A signed-in reader sees the panels")).toEqual([
      { text: "A signed-in reader sees the panels", ticked: false, explained: false },
    ]);
  });

  it.each([
    ["the rule's own shape", NOT_TICKED, true],
    ["a reason that never says not ticked", SENTENCE, true],
    ["a reason wrapped onto the next line", WRAPPED, true],
    ["a wrapped reason with Windows line endings", WRAPPED.replace("\n", "\r\n"), true],
    ["an em dash alone", "- [ ] Find the cause — the collision above is a guess", false],
    ["bold alone", "- [ ] A script that **resolves** the issue it closes", false],
    ["a paragraph after a blank line", "- [ ] bare\n\nA note — **not this box's reason.**", false],
    ["the next heading's text", "- [ ] bare\n## Notes — **not a reason either**", false],
    ["an indented heading", "- [ ] bare\n   ## Notes — **no**", false],
    ["a hashtag, which is not a heading", "- [ ] bare\n#tag — **and this is the reason.**", true],
    ["the next list item", "- [ ] bare\n- a note — **not a reason**", false],
  ])("reads %s", (_case, body, explained) => {
    expect(boxesIn(body)[0]?.explained).toBe(explained);
  });

  it("does not let the next box's reason explain the one above it", () => {
    const boxes = boxesIn("- [ ] bare\n- [ ] explained — **because of this.**");
    expect(boxes.map((box) => box.explained)).toEqual([false, true]);
  });

  it("leaves out boxes drawn inside a fence, and reads on after it", () => {
    const body = [
      "- [x] a real one",
      "```",
      "- [ ] The criterion — **not ticked: an example, not a box.**",
      "- [ ] and a bare one",
      "```",
      "- [ ] a real bare one",
    ].join("\n");
    expect(boxesIn(body).map((box) => box.text)).toEqual(["a real one", "a real bare one"]);
  });

  it("takes a tilde fence, and a fence ends the box above it", () => {
    expect(boxesIn("~~~\n- [ ] example\n~~~")).toEqual([]);
    expect(boxesIn("- [ ] bare\n```\n— **an example's text**\n```")[0]?.explained).toBe(false);
  });

  it("finds nothing in prose, and reads a template's empty boxes as bare", () => {
    expect(boxesIn("## Summary\n\nJust prose, and a - dash.")).toEqual([]);
    expect(boxesIn("- [ ]\n- [ ]").map((box) => box.explained)).toEqual([false, false]);
  });
});

describe("bareBoxes", () => {
  it("is empty when every box is ticked or says why", () => {
    expect(bareBoxes(`- [x] one\n${NOT_TICKED}`)).toEqual([]);
  });

  it("names the box that is neither", () => {
    expect(bareBoxes(`- [x] one\n- [ ] two\n${NOT_TICKED}`).map((box) => box.text)).toEqual([
      "two",
    ]);
  });
});

describe("judge", () => {
  const bare = (text: string) => ({ text, ticked: false, explained: false });

  it("names each failing issue and box, then says what a tick means", () => {
    const { passed, lines } = judge(
      [
        { issue: { repository: HERE, number: 1 }, bare: [bare("one")] },
        { issue: { repository: HERE, number: 2 }, bare: [] },
        { issue: { repository: "a/b", number: 3 }, bare: [bare("two"), bare("three")] },
      ],
      HERE
    );
    const text = lines.join("\n");
    expect(passed).toBe(false);
    expect(lines[0]).toBe("#1 has a box that is neither ticked nor explained:");
    expect(text).toContain("a/b#3 has 2 boxes that are neither ticked nor explained:");
    expect(text).toContain("  - [ ] three");
    expect(text).not.toContain("#2");
    expect(text).toContain("verified, not because the code was written");
    expect(text).toContain("  - [ ] The criterion — **not ticked: why**");
    expect(text).toContain("re-run it");
  });

  it("says what it checked when nothing is bare", () => {
    expect(
      judge(
        [
          { issue: { repository: HERE, number: 1 }, bare: [] },
          { issue: { repository: "a/b", number: 2 }, bare: [] },
        ],
        HERE
      )
    ).toEqual({ passed: true, lines: ["Every checkbox on #1, a/b#2 is ticked or says why not."] });
  });

  it("passes a pull request that closes no issue, and says so", () => {
    expect(judge([], HERE)).toEqual({
      passed: true,
      lines: ["This pull request closes no issue, so there are no boxes to check."],
    });
  });
});
