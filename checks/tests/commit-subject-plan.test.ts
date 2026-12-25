/**
 * The commit-subject rule: one case for each shape it refuses, the variants of
 * each, the near-misses it lets pass with the false refusal each guards
 * against, and every subject on workbench's own `main`.
 *
 * decisions/020-commit-subject-check.md
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { processPhrase, refusal, subjectOf } from "../commit-subject-plan.ts";

/**
 * The subjects on workbench's own `main`, newest first, as `git log --format=%s`
 * gave them; refreshed as `main` grows.
 *
 * decisions/020-commit-subject-check.md
 */
function mainSubjects(): string[] {
  const file = join(import.meta.dirname, "fixtures/main-subjects/workbench.txt");
  return readFileSync(file, "utf8").split("\n").filter(Boolean);
}

describe("processPhrase", () => {
  it.each([
    ["an answer to the review", "fix: address review feedback", "address review"],
    ["an answer to the reviewer, named", "chore: answer Sourcery", "answer Sourcery"],
    ["fixing a review's findings", "fix: fix Sourcery's findings", "fix Sourcery's findings"],
    [
      "fixing findings from a review",
      "fix: fix findings from Sourcery review",
      "fix findings from Sourcery review",
    ],
    [
      "applying a review's suggestions",
      "fix: applied Sourcery's review suggestions",
      "applied Sourcery's review suggestions",
    ],
    ["a numbered review round", "chore: review round 2", "review round 2"],
    ["a change made per a review", "docs: fix wording per Sourcery review", "per Sourcery review"],
    [
      "an answered round, without an ordinal",
      "fix: answer the SourceryAI round",
      "answer the SourceryAI round",
    ],
    [
      "an answered round, with an ordinal",
      "fix: answer the second Sourcery round",
      "answer the second Sourcery round",
    ],
  ])("refuses %s: %j", (_shape, subject, phrase) => {
    expect(processPhrase(subject)).toBe(phrase);
  });

  it.each([
    ["fix: answer Sourcery's second review", "answer Sourcery's second review"],
    ["fix: respond to comments", "respond to comments"],
    ["fix: answer the 3rd review round", "answer the 3rd review"],
    ["fix: answer the fifth Sourcery round on totals", "answer the fifth Sourcery round"],
    ["fix: respond to the last Sonar rounds", "respond to the last Sonar rounds"],
    ["fix: answer the Sourcery round", "answer the Sourcery"],
    ["fix: answer the next Sourcery round", "answer the next Sourcery round"],
    ["fix: reply to the final SonarCloud rounds", "reply to the final SonarCloud rounds"],
    ["fix: respond to 2nd review round", "respond to 2nd review"],
    ["fix: address the 12th Sonar round", "address the 12th Sonar round"],
    ["chore: address SonarCloud", "address SonarCloud"],
    ["fix: reply to the reviewer", "reply to the reviewer"],
    ["fix: fix the SonarCloud review comments", "fix the SonarCloud review comments"],
    ["chore: review round two", "review round two"],
    [
      "refactor: extract the page context, addressing Sourcery review",
      "addressing Sourcery review",
    ],
    ["refactor: address Sourcery review on PR #12", "address Sourcery review"],
    ["fix: address Sourcery review findings on PR #5", "address Sourcery review"],
    ["chore: address review feedback for CI, logging, and tests", "address review"],
  ])("refuses the variant %j, naming %j", (subject, phrase) => {
    expect(processPhrase(subject)).toBe(phrase);
  });

  it.each([
    [
      "feat: answers come from the cache, and the comments table is dropped",
      "a phrase split across clauses",
    ],
    ["fix: keep the review round-trip under a second", "a round-trip is not a round"],
    ["feat: round the answer to two decimals", "rounding is not a round"],
    ["docs: say the address book is ours", "an address that is not an answer"],
    ["fix: answer the second round", "a round with no review named"],
    ["chore: address flaky test in sonar-gate", "an answer word before a tool's name in a path"],
    [
      "fix: address timeout when reading SonarCloud measures",
      "a reviewer named later in the clause",
    ],
    ["fix: address missing rounds in the retry loop", "rounds that are not a review's"],
    ["fix: address the slow Sonar round-trip", "a reviewer's round-trip"],
    ["fix: address the slow Sonar round trip", "a round trip written as two words"],
    ["docs: answer why SonarCloud rounds coverage down", "rounds as a verb"],
    ["fix: address both Sonar rounding errors", "rounding after a reviewer's name"],
    ["fix: address the worst Sonar round-trip", "a word ending like an ordinal"],
    ["fix: address the latest Sonar round-trip", "an ordinal before a round-trip"],
    ["fix: address both Sonar rounds", "a word ending like an ordinal, before rounds"],
    ["feat: replace the first review rounds with one pass", "replace, which is not reply"],
    ["feat: replay the last review rounds in the log", "replay, which is not reply"],
    ["feat: check that an applied migration is never edited", "applied, with no suggestion"],
    ["chore: Sourcery reviews only changed lines", "the reviewer as the subject of a sentence"],
    ["feat: say which kind of Sourcery review a head has", "a review that is the change's subject"],
  ])("lets %j pass: %s", (subject) => {
    expect(processPhrase(subject)).toBeNull();
  });

  it("refuses nothing on workbench's own main", () => {
    const refused = mainSubjects().filter((subject) => processPhrase(subject) !== null);
    expect(refused).toEqual([]);
  });
});

describe("subjectOf", () => {
  it.each([
    ["feat: one\n\nbody", "feat: one"],
    ["\n\n  fix: two  \r\nbody", "fix: two"],
    ["# chore: three\n", "# chore: three"],
    ["", ""],
  ])("reads %j as %j", (message, subject) => {
    expect(subjectOf(message)).toBe(subject);
  });
});

describe("refusal", () => {
  it("names one offender with its commit, and says what to write instead", () => {
    const lines = refusal([
      { commit: "a".repeat(40), subject: "fix: answer Sourcery", phrase: "answer Sourcery" },
    ]);
    expect(lines[0]).toBe("Refused: a commit subject names the review instead of the change:");
    expect(lines[1]).toBe('  aaaaaaa fix: answer Sourcery  ("answer Sourcery")');
    expect(lines).toContain("  feat: check that an applied migration is never edited");
  });

  it("counts several offenders, and names one without a commit by its subject alone", () => {
    const lines = refusal([
      { commit: null, subject: "a", phrase: "x" },
      { commit: null, subject: "b", phrase: "y" },
    ]);
    expect(lines[0]).toBe("Refused: 2 commit subjects name the review instead of the change:");
    expect(lines[1]).toBe('  a  ("x")');
  });
});
