/**
 * What the Sonar gate asks for, how it reads SonarCloud's answers, and its
 * verdict.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { describe, expect, it } from "vitest";
import {
  analysedRevision,
  duplicatedLines,
  hotspotFindings,
  issueFindings,
  paths,
  type SonarScope,
  scopeFromArguments,
  scopeName,
  verdict,
} from "../sonar-gate-plan.ts";

const pr: SonarScope = { pullRequest: 26 };
const main: SonarScope = { branch: "main" };
const commit = "a".repeat(40);
const none = { total: 0, lines: [] };

/**
 * A measures answer with the given metrics, overall or new-code shaped.
 *
 * decisions/019-strict-sonar-gate.md
 */
function measures(values: Record<string, string | { period: string }>): unknown {
  return {
    component: {
      measures: Object.entries(values).map(([metric, value]) =>
        typeof value === "string"
          ? { metric, value }
          : { metric, periods: [{ index: 1, value: value.period }] }
      ),
    },
  };
}

describe("paths", () => {
  it("asks for every issue, waived ones included, of a pull request", () => {
    expect(paths.issues("p", pr)).toBe(
      "/api/issues/search?componentKeys=p&issueStatuses=OPEN%2CCONFIRMED%2CACCEPTED%2CFALSE_POSITIVE&ps=500&pullRequest=26"
    );
  });

  it("asks for hotspots by review status, on main", () => {
    expect(paths.hotspots("p", main, "REVIEWED")).toBe(
      "/api/hotspots/search?projectKey=p&status=REVIEWED&ps=500&branch=main"
    );
  });

  it.each([
    [pr, "new_duplicated_lines", "pullRequest=26"],
    [main, "duplicated_lines", "branch=main"],
  ])("asks for %j's duplication as %s", (scope, metric, where) => {
    expect(paths.duplication("p", scope)).toBe(
      `/api/measures/component?component=p&metricKeys=${metric}%2Cnew_lines%2Cnew_violations&${where}`
    );
  });

  it("asks for the branch's latest analysis", () => {
    expect(paths.analysis("p", "trunk")).toBe(
      "/api/project_analyses/search?project=p&branch=trunk&ps=1"
    );
  });
});

describe("scopeName", () => {
  it.each([
    [pr, "pull request #26"],
    [main, "main"],
    [{ branch: "main", revision: commit } as SonarScope, "main at aaaaaaa"],
    [{ branch: "trunk" } as SonarScope, "trunk"],
  ])("names %j as %s", (scope, name) => {
    expect(scopeName(scope)).toBe(name);
  });
});

describe("issueFindings", () => {
  it("names each issue's place, rule, waiver and message", () => {
    const answer = {
      paging: { total: 3 },
      issues: [
        { component: "p:checks/a.ts", line: 4, rule: "ts:S1", message: "one", issueStatus: "OPEN" },
        { component: "p:b.yml", rule: "y:S2", message: "two", issueStatus: "ACCEPTED" },
        { line: 1, rule: "ts:S3", message: "three", issueStatus: "FALSE_POSITIVE" },
      ],
    };
    expect(issueFindings(answer)).toEqual({
      total: 3,
      lines: [
        "  checks/a.ts:4 ts:S1: one",
        "  b.yml y:S2 (accepted in SonarCloud): two",
        "  ?:1 ts:S3 (marked false positive in SonarCloud): three",
      ],
    });
  });

  it("reads a top-level total", () => {
    expect(issueFindings({ total: 0, issues: [] })).toEqual(none);
  });

  it.each([[{ issues: [] }], [{ total: 1 }], [null]])("throws on %j", (answer) => {
    expect(() => issueFindings(answer)).toThrow("no issues list and total");
  });
});

describe("hotspotFindings", () => {
  it("names each hotspot's place, rule, category, review and message", () => {
    const answer = {
      paging: { total: 2 },
      hotspots: [
        {
          component: "p:a.ts",
          line: 2,
          ruleKey: "ts:S5",
          securityCategory: "dos",
          status: "TO_REVIEW",
          message: "m",
        },
        {
          component: "p:b.ts",
          ruleKey: "ts:S6",
          securityCategory: "xss",
          status: "REVIEWED",
          resolution: "SAFE",
          message: "n",
        },
      ],
    };
    expect(hotspotFindings(answer).lines).toEqual([
      "  a.ts:2 ts:S5 (dos, TO_REVIEW): m",
      "  b.ts ts:S6 (xss, REVIEWED as SAFE in SonarCloud): n",
    ]);
  });

  it("throws without a hotspots list", () => {
    expect(() => hotspotFindings({ paging: { total: 0 } })).toThrow("no hotspots list and total");
  });
});

describe("duplicatedLines", () => {
  it.each([
    [measures({ duplicated_lines: "4" }), main, 4],
    [measures({ new_duplicated_lines: { period: "2" } }), pr, 2],
    [measures({ new_violations: { period: "0" } }), pr, 0],
    [measures({ new_lines: { period: "0" }, new_violations: { period: "0" } }), pr, 0],
  ])("reads %j for %j as %i", (answer, scope, lines) => {
    expect(duplicatedLines(answer, scope)).toBe(lines);
  });

  it.each([
    ["missing on main", measures({ new_violations: { period: "0" } }), main],
    [
      "missing beside new lines",
      measures({ new_lines: { period: "5" }, new_violations: { period: "0" } }),
      pr,
    ],
    ["missing with no readable new_violations", measures({}), pr],
    [
      "unreadable",
      measures({ new_duplicated_lines: { period: "n/a" }, new_violations: { period: "0" } }),
      pr,
    ],
    ["blank", measures({ duplicated_lines: " " }), main],
    ["in no answer at all", null, pr],
  ])("throws when the count is %s", (_case, answer, scope) => {
    expect(() => duplicatedLines(answer, scope)).toThrow("no readable");
  });
});

describe("analysedRevision", () => {
  it("reads the latest analysis's commit", () => {
    expect(analysedRevision({ analyses: [{ revision: commit }] })).toBe(commit);
  });

  it.each([[{ analyses: [] }], [{}], [null], [{ analyses: [{ revision: "--all" }] }]])(
    "throws on %j",
    (answer) => {
      expect(() => analysedRevision(answer)).toThrow("names no analysed commit");
    }
  );
});

describe("verdict", () => {
  it("passes with nothing held", () => {
    expect(verdict(pr, { issues: none, hotspots: none, duplicated: 0 })).toEqual({
      passed: true,
      lines: [
        "SonarCloud, pull request #26:",
        "Issues: 0",
        "Security hotspots: 0",
        "Duplicated lines: 0",
      ],
    });
  });

  it.each([
    [
      "an issue",
      { issues: { total: 1, lines: ["  a.ts ts:S1: x"] }, hotspots: none, duplicated: 0 },
    ],
    [
      "a hotspot",
      { issues: none, hotspots: { total: 1, lines: ["  a.ts ts:S5: y"] }, duplicated: 0 },
    ],
    ["a duplicated line", { issues: none, hotspots: none, duplicated: 1 }],
  ])("fails on %s", (_case, report) => {
    expect(verdict(pr, report).passed).toBe(false);
  });

  it("counts the larger of the total and the rows, and says how many were not listed", () => {
    const fewer = verdict(main, {
      issues: { total: 0, lines: ["  a"] },
      hotspots: { total: 3, lines: ["  b"] },
      duplicated: 0,
    });
    expect(fewer.lines).toEqual([
      "SonarCloud, main:",
      "Issues: 1",
      "  a",
      "Security hotspots: 3",
      "  b",
      "  …and 2 more",
      "Duplicated lines: 0",
    ]);
  });

  it("fails main at a commit whose latest analysis is of another, saying how to tell which came first", () => {
    const scope: SonarScope = { branch: "main", revision: commit };
    const judged = verdict(scope, {
      issues: none,
      hotspots: none,
      duplicated: 0,
      analysed: "b".repeat(40),
    });
    expect(judged.passed).toBe(false);
    expect(judged.lines[1]).toBe(
      `  Its latest analysis is of bbbbbbb, not aaaaaaa. After a fetch, \`git merge-base --is-ancestor ${commit} ${"b".repeat(40)}\` tells which came first: exit 0, a later push's gate judges main and this run can be left; exit 1, rerun it; any other exit, git could not tell, so fetch again before deciding.`
    );
    expect(
      verdict(scope, { issues: none, hotspots: none, duplicated: 0, analysed: commit }).passed
    ).toBe(true);
  });

  it("names the branch it judges, not main, when that branch's analysis is of another commit", () => {
    const report = { issues: none, hotspots: none, duplicated: 0, analysed: "b".repeat(40) };
    const judged = verdict({ branch: "trunk", revision: commit }, report);
    expect(judged.lines[0]).toBe("SonarCloud, trunk at aaaaaaa:");
    expect(judged.lines[1]).toContain("a later push's gate judges trunk");
  });
});

describe("scopeFromArguments", () => {
  it.each([
    [["26"], { pullRequest: 26 }],
    [["main"], { branch: "main" }],
    [["main", commit], { branch: "main", revision: commit }],
    [["trunk", commit], { branch: "trunk", revision: commit }],
    [["release/1.2"], { branch: "release/1.2" }],
    [["release/1.0+hotfix"], { branch: "release/1.0+hotfix" }],
    [["123", commit], { branch: "123", revision: commit }],
    [["a~b"], null],
    [["a\u0007b"], null],
    [["0x10"], { branch: "0x10" }],
    [[], null],
    [["0"], null],
    [["-x"], null],
    [["a b"], null],
    [["26", "extra"], null],
    [["main", "abc1234"], null],
    [["main", commit, "extra"], null],
    [["99999999999999999999"], null],
  ])("reads %j as %j", (args, scope) => {
    expect(scopeFromArguments(args)).toEqual(scope);
  });
});
