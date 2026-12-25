/**
 * The commit-subject rule, against the shapes it refuses, the near-misses it
 * lets pass, and every subject on the three repositories' `main`.
 *
 * decisions/020-commit-subject-check.md
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { processPhrase, refusal, subjectOf } from "../commit-subject-plan.ts";

/**
 * The subjects on a repository's `main`, newest first, as `git log --format=%s` gave them.
 *
 * decisions/020-commit-subject-check.md
 */
function mainSubjects(repository: string): string[] {
  const file = join(import.meta.dirname, "fixtures/main-subjects", `${repository}.txt`);
  return readFileSync(file, "utf8").split("\n").filter(Boolean);
}

/**
 * The subjects on the apps' `main` that name the review: footy-trends' from
 * before squash merges, treenivihko's from a review's rounds.
 *
 * decisions/020-commit-subject-check.md
 */
const KNOWN_OFFENDERS = [
  "refactor: remove duplicate/unused TASO cache TTL constants, addressing Sourcery review on PR #121",
  "refactor: address Sourcery review on PR #120",
  "refactor: extract shared resolveBasePageContext, addressing Sourcery review",
  "docs: fix awkward wording per Sourcery review",
  "fix: address Sourcery review findings on PR #55",
  "chore: address review feedback for CI, logging, and tests",
  "fix: answer the fifth Sourcery round on periods and sessions",
  "fix: answer the fourth Sourcery round on periods and sessions",
  "fix: answer the third Sourcery round on periods and sessions",
  "fix: answer the second Sourcery round on periods and sessions",
];

describe("processPhrase", () => {
  it.each([
    ["fix: answer Sourcery's second review", "answer Sourcery's second review"],
    ["fix: address review feedback", "address review"],
    ["fix: respond to comments", "respond to comments"],
    ["fix: answer the second Sourcery round", "answer the second Sourcery round"],
    ["fix: answer the 3rd review round", "answer the 3rd review"],
    ["fix: answer the fifth Sourcery round on periods", "answer the fifth Sourcery round"],
    ["fix: respond to the last Sonar rounds", "respond to the last Sonar rounds"],
    ["fix: answer the Sourcery round", "answer the Sourcery"],
    ["fix: answer the SourceryAI round", "answer the SourceryAI round"],
    ["fix: answer the next Sourcery round", "answer the next Sourcery round"],
    ["fix: reply to the final SonarCloud rounds", "reply to the final SonarCloud rounds"],
    ["fix: respond to 2nd review round", "respond to 2nd review"],
    ["fix: address the 12th Sonar round", "address the 12th Sonar round"],
    ["chore: answer Sourcery", "answer Sourcery"],
    ["chore: address SonarCloud", "address SonarCloud"],
    ["fix: reply to the reviewer", "reply to the reviewer"],
    ["fix: fix Sourcery's findings", "fix Sourcery's findings"],
    ["fix: fix the SonarCloud review comments", "fix the SonarCloud review comments"],
    ["fix: fix findings from Sourcery review", "fix findings from Sourcery review"],
    ["fix: applied Sourcery's review suggestions", "applied Sourcery's review suggestions"],
    ["chore: review round 2", "review round 2"],
    ["chore: review round two", "review round two"],
    ["docs: fix wording per Sourcery review", "per Sourcery review"],
  ])("refuses %j, naming %j", (subject, phrase) => {
    expect(processPhrase(subject)).toBe(phrase);
  });

  it.each([
    "feat: answers come from the cache, and the comments table is dropped",
    "fix: keep the review round-trip under a second",
    "feat: round the answer to two decimals",
    "docs: say the address book is ours",
    "fix: answer the second round",
    "chore: address flaky test in sonar-gate",
    "fix: address timeout when reading SonarCloud measures",
    "fix: address missing rounds in circuit workouts",
    "fix: address the slow Sonar round-trip",
    "fix: address the slow Sonar round trip",
    "docs: answer why SonarCloud rounds coverage down",
    "fix: address both Sonar rounding errors",
    "fix: address the worst Sonar round-trip",
    "fix: address the latest Sonar round-trip",
    "fix: address both Sonar rounds",
    "feat: replace the first review rounds with one pass",
    "feat: replay the last review rounds in the log",
    "feat: check that an applied migration is never edited",
    "chore: Sourcery reviews only changed lines",
    "feat: check:sourcery says which kind of Sourcery review a head has",
  ])("lets %j pass", (subject) => {
    expect(processPhrase(subject)).toBeNull();
  });

  it.each(["workbench", "footy-trends", "treenivihko"])(
    "refuses on %s's main only the known offenders",
    (repository) => {
      const refused = mainSubjects(repository).filter((subject) => processPhrase(subject) !== null);
      expect(refused.every((subject) => KNOWN_OFFENDERS.includes(subject))).toBe(true);
    }
  );

  it("refuses every known offender, so the histories prove the rule", () => {
    const all = ["workbench", "footy-trends", "treenivihko"].flatMap(mainSubjects);
    for (const offender of KNOWN_OFFENDERS) {
      expect(all).toContain(offender);
      expect(processPhrase(offender)).not.toBeNull();
    }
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
