/**
 * Whether Sourcery's review of a pull request's head is enough: its kinds of
 * review, documentation since a full review, a dismissed review, unanswered
 * threads, commits rated by their author, and the command around them, with
 * GitHub's CLI stood in for.
 *
 * decisions/053-plugin.md
 * decisions/068-risk-rated-commits.md
 * decisions/093-unread-ratings-list.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isDocumentation,
  isRatable,
  type Judged,
  ratingsFrom,
  reviewKind,
  SOURCERY_LOGIN,
  verdict,
} from "../sourcery-plan.ts";
import { runCommand, startCommand, USAGE } from "../sourcery-steps.ts";
import { failed, fakeGh, ok, type Rule, recorder } from "./gh.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

const HEAD = "b".repeat(40);
const BEFORE = "a".repeat(40);
const FULL = "Hey - I've reviewed your changes and they look great!";
const QUICK = "### Sourcery assessment\n\n**Approved.**";

/**
 * A judgement of a full review with nothing else wrong, `more` changed.
 *
 * decisions/053-plugin.md
 */
const judged = (more: Partial<Judged>): Judged => ({
  pull: 9,
  head: HEAD,
  kind: "full",
  check: "success",
  dismissed: false,
  since: undefined,
  unanswered: 0,
  ...more,
});

describe("reviewKind and verdict", () => {
  it.each([
    [FULL, "full"],
    [QUICK, "quick"],
    ["New gaps against the [linked issues](https://example.com/pull/9#issuecomment-1)", "quick"],
    ["Sorry, this pull request has used its review budget", "budget"],
    ["**Sorry @x, this pull request is too large to review**", "skip"],
    ["Something else", undefined],
  ])("reads %j as %s", (body, kind) => {
    expect(reviewKind(body)).toBe(kind);
  });

  it("passes a full review, and the quick check over documentation since one", () => {
    expect(verdict(judged({})).lines).toEqual([
      `#9 at bbbbbbb: full review.`,
      "Check-run: success.",
      "Enough to hand off.",
    ]);
    const docs = { commit: BEFORE, ahead: true, complete: true, paths: ["README.md"] };
    expect(verdict(judged({ kind: "quick", since: docs })).passed).toBe(true);
    expect(verdict(judged({ kind: "nothing", since: docs })).passed).toBe(true);
  });

  it("fails code, a rebase, a long list, silence beside no green run, a refusal and unanswered threads", () => {
    const since = { commit: BEFORE, ahead: true, complete: true, paths: ["README.md"] };
    const failing: Partial<Judged>[] = [
      { kind: "quick", since: { ...since, paths: ["src/a.ts", "tests/x.md"] } },
      { kind: "quick", since: { ...since, paths: ["plugin/skills/start/SKILL.md"] } },
      ...["src/__tests__/notes.md", "Tests/a.md", "spec/b.md", "app/specs/c.md"].map((path) => ({
        kind: "quick" as const,
        since: { ...since, paths: [path] },
      })),
      { kind: "quick", since: { ...since, ahead: false } },
      { kind: "quick", since: { ...since, complete: false } },
      { kind: "quick", since: undefined },
      { kind: "nothing", since, check: null },
      { kind: "nothing", since, dismissed: true },
      { kind: "budget" },
      { kind: "skip", check: undefined },
      { unanswered: 2 },
    ];
    expect(failing.map((more) => verdict(judged(more)).passed)).toEqual(failing.map(() => false));
    expect(
      verdict(
        judged({
          kind: "quick",
          since: { ...since, ahead: false, complete: false, paths: ["a.ts"] },
        })
      ).lines
    ).toContain("Changed since the full review of aaaaaaa, rebased since, and possibly more:");
    expect(verdict(judged({ kind: "quick" })).lines).toContain("No full review came before it.");
    expect(
      verdict(judged({ kind: "nothing", check: null, dismissed: true, unanswered: 1 })).lines
    ).toEqual([
      "#9 at bbbbbbb: no review.",
      "Check-run: running.",
      "A full review of this head was dismissed, and does not count.",
      "No full review came before it.",
      "1 of Sourcery's threads are unanswered.",
      "Not enough to hand off: it needs a full review, or every commit since one rated low, and every thread answered.",
    ]);
  });
});

describe("commits rated by their author", () => {
  const one = "c".repeat(40);
  const two = "d".repeat(40);

  it("rates a commit low only when the author rates it low exactly and names it nowhere else", () => {
    const rate = (...bodies: string[]) =>
      ratingsFrom(
        bodies.map((body) => ({ author: "author", body })),
        "author",
        [one, two]
      );
    expect(rate(`Risk: low for ${one}: a test`, `Risk: low for ${two}: a typo`)).toEqual({
      [one]: "low",
      [two]: "low",
    });
    // The same low rating posted twice, as a retried post would, says nothing new.
    expect(rate(`Risk: low for ${one}: a test`, `Risk: low for ${one}: a test`)[one]).toBe("low");
    // Any other mention, a high rating however written among them, makes it high.
    for (const later of [
      `Risk: high for ${one}: logic`,
      `- Risk: high for ${one.slice(0, 7)}`,
      `**Risk:** high for ${one}`,
      `Risk for ${one}: high`,
      `Risk: low for ${two}: and ${one} too`,
      `Risk: high, decade${one}`,
      `${two}${one.slice(0, 7)}`,
    ]) {
      expect(rate(`Risk: low for ${one}: a test`, later)[one], later).toBe("high");
    }
    // A low rating must be exact: no reason, or a short id, rates nothing low.
    expect(rate(`Risk: low for ${one}`)).toEqual({ [one]: "high" });
    expect(rate(`Risk: low for ${one.slice(0, 7)}: short`)).toEqual({ [one]: "high" });
    expect(rate("nothing here")).toEqual({});
    // Nobody else's comments count.
    const others = [{ author: "someone", body: `Risk: high for ${one}: says so` }];
    expect(ratingsFrom(others, "author", [one])).toEqual({});
  });

  it("lets a rating judge only source and tests, never configuration, a dot-folder or instructions", () => {
    // A script in a plain folder is source, whatever the folder's name; a GitHub workflow sits in a dot-folder.
    for (const path of [
      "ci/workflows/build.ts",
      "src/a.ts",
      "plugin/sourcery-plan.ts",
      "tests/a.test.ts",
      "web/App.tsx",
      "lib/x.mjs",
    ]) {
      expect(isRatable(path), path).toBe(true);
    }
    const guarded = [
      "packages/web/.eslintrc.cjs",
      "karma.conf.js",
      "gulpfile.ts",
      "vitest.workspace.ts",
      "packages/e2e/wdio.conf.ts",
      "vitest.config.ts",
      "biome.json",
      "package.json",
      "tsconfig.json",
      ".github/workflows/ci.yml",
      ".github/scripts/x.js",
      ".eslintrc.js",
      "plugin/skills/x/helper.ts",
      "sonar-project.properties",
      "README.md",
    ];
    for (const path of guarded) expect(isRatable(path), path).toBe(false);
  });

  it("passes the quick check over code only when every commit since is rated low", () => {
    const since = { commit: BEFORE, ahead: true, complete: true, paths: ["src/a.ts"] };
    const low = { [one]: "low", [two]: "low" } as const;
    const quick = (more: object) =>
      verdict(judged({ kind: "quick", since: { ...since, ...more } }));
    expect(quick({ commits: [one, two], ratings: low }).passed).toBe(true);
    expect(quick({ commits: [one, two], ratings: { ...low, [two]: "high" } }).passed).toBe(false);
    expect(quick({ commits: [one, two], ratings: { [one]: "low" } }).passed).toBe(false);
    expect(quick({ commits: [], ratings: {} }).passed).toBe(false);
    // Code changed and changed back leaves no file: its commits are rated like any.
    expect(quick({ paths: [], commits: [one], ratings: { [one]: "low" } }).passed).toBe(true);
    expect(quick({ paths: [], commits: [one], ratings: {} }).passed).toBe(false);
    expect(quick({ commits: [one, two], ratings: { [one]: "low" } }).lines).toEqual(
      expect.arrayContaining([
        "Commits since, as their author rated them:",
        "  low: ccccccc",
        "  not rated: ddddddd",
      ])
    );
  });

  it("counts only READMEs, changelogs and docs as documentation, any other Markdown as code", () => {
    const code = [
      "CLAUDE.md",
      "CLAUDE.local.md",
      "AGENTS.md",
      "REVIEW.md",
      "REVIEW_RULES.md",
      "presets/shared-rules.md",
      ".github/PULL_REQUEST_TEMPLATE.md",
      ".github/docs/a.md",
      ".claude/agents/reviewer.md",
      "plugin/skills/open-pr/SKILL.md",
      "plugin/skills/open-pr/README.md",
      "plugin/skills/x/docs/rules.md",
      "docs/skills-src/open-pr/SKILL.md",
      "plugin/commands/README.md",
      "plugin/agents/CHANGELOG.md",
      "docs/CLAUDE.md",
      "src/docs/a.md",
      "tests/docs/a.md",
    ];
    for (const path of code) expect(isDocumentation(path), path).toBe(false);
    for (const path of [
      "README.md",
      "ci/README.md",
      "CHANGELOG.md",
      "docs/setup/007.md",
      "decisions/068-a.md",
    ]) {
      expect(isDocumentation(path), path).toBe(true);
    }
  });
});

/**
 * A review as GitHub's API lists it.
 *
 * decisions/053-plugin.md
 */
const apiReview = (
  commit: string,
  body: string | null,
  state = "COMMENTED",
  at = "2026-12-28T10:00:00Z",
  login: string | null = SOURCERY_LOGIN
) =>
  JSON.stringify({
    user: login === null ? null : { login },
    commit_id: commit,
    state,
    body,
    submitted_at: at,
  });

/**
 * A review thread, resolved or not, with comments by `logins`, and more
 * comments than were read when `more`.
 *
 * decisions/053-plugin.md
 */
function thread(isResolved: boolean, logins: (string | null)[], more = false) {
  return {
    isResolved,
    comments: {
      pageInfo: { hasNextPage: more },
      nodes: logins.map((login) => ({ author: login === null ? null : { login } })),
    },
  };
}

/**
 * The rules of pull request #9 at `HEAD` with `reviews`, Sourcery's runs, and
 * `threads`.
 *
 * decisions/053-plugin.md
 */
function pull(reviews: string[], threads: unknown[] = [], runs: unknown[] = []): Rule[] {
  return [
    [["repo", "nameWithOwner"], ok("example/project\n")],
    [["pulls/9 --jq .head.sha"], ok(`${HEAD}\n`)],
    [["pulls/9/reviews"], ok(reviews.join("\n"))],
    [[`commits/${HEAD}/check-runs`], ok(runs.map((run) => JSON.stringify(run)).join("\n"))],
    [
      ["api repos/", "compare/"],
      ok({ status: "ahead", files: [{ filename: "docs/a.md" }], total_commits: 0 }),
    ],
    [["reviewThreads"], threadPage(threads, null)],
    [["contents/.sourcery.yaml"], ok("")],
    [["pulls/9 --jq [.base.ref"], ok(JSON.stringify(["main", BEFORE, HEAD]))],
    [["compare/", ".commits[]"], ok("")],
    [["pulls/9 --jq .user.login"], ok("author\n")],
    [["issues/9/comments"], ok("")],
    [["collaborators/author/permission"], ok("write\n")],
  ];
}

/**
 * The GraphQL answer of one page of `threads`, followed by more from `cursor`
 * unless it is null.
 *
 * decisions/053-plugin.md
 */
function threadPage(threads: unknown[], cursor: string | null) {
  const pageInfo = { hasNextPage: cursor !== null, endCursor: cursor };
  return ok({
    data: { repository: { pullRequest: { reviewThreads: { pageInfo, nodes: threads } } } },
  });
}

/**
 * Runs the command on `rules` with `args`.
 *
 * decisions/053-plugin.md
 */
function run(rules: Rule[], args = ["9"]) {
  const { gh } = fakeGh(rules);
  const output = recorder();
  return { code: runCommand(["node", "sourcery", ...args], gh, output), output };
}

describe("runCommand", () => {
  it("passes a full review of the head", () => {
    const { code, output } = run(pull([apiReview(HEAD, FULL), apiReview(HEAD, "")]));
    expect([code, output.outs.at(-1)]).toEqual([0, "Enough to hand off."]);
  });

  it("passes the quick check over documentation since the last full review, and reads Sourcery's latest run", () => {
    const runs = [
      { id: 1, app: { slug: "sourcery-ai" }, conclusion: "failure" },
      { id: 2, app: { slug: "sourcery-ai" }, conclusion: "success" },
      { id: 3, app: null, conclusion: "failure" },
    ];
    const reviews = [
      apiReview("c".repeat(40), FULL, "DISMISSED", "2026-12-27T09:00:00Z"),
      apiReview(BEFORE, FULL, "DISMISSED"),
      apiReview(HEAD, QUICK, "COMMENTED", "2026-12-28T12:00:00Z"),
      apiReview(HEAD, QUICK),
      apiReview(HEAD, null),
      apiReview(HEAD, "fixed", "COMMENTED", "2026-12-28T11:00:00Z", "someone"),
    ];
    const { gh, calls } = fakeGh(pull(reviews, [], runs));
    const output = recorder();
    expect(runCommand(["node", "sourcery", "9"], gh, output)).toBe(0);
    expect(calls.find((call) => call.join(" ").includes("compare/"))?.[1]).toMatch(/\?per_page=1$/);
    expect(output.outs).toContain("Check-run: success.");
    expect(output.outs).toContain("  documentation: docs/a.md");
  });

  it("fails while one of Sourcery's threads has no answer, and a dismissed full review counts for nothing", () => {
    const threads = [
      thread(false, ["sourcery-ai"]),
      thread(false, ["sourcery-ai", "someone"]),
      thread(true, [null]),
      thread(false, ["sourcery-ai[bot]"]),
      thread(false, ["sourcery"]),
    ];
    const reviews = [
      apiReview(HEAD, FULL, "DISMISSED"),
      apiReview(HEAD, FULL, "COMMENTED", "2026-12-28T09:00:00Z", null),
    ];
    const { code, output } = run(pull(reviews, threads));
    expect(code).toBe(1);
    expect(output.errs).toContain("2 of Sourcery's threads are unanswered.");
    expect(output.errs).toContain("A full review of this head was dismissed, and does not count.");
  });

  it("passes on Sourcery's part, and says why, where the repository has no .sourcery.yaml", () => {
    const rules = pull([]);
    rules[6] = [["contents/.sourcery.yaml"], failed("gh: Not Found (HTTP 404)")];
    const { code, output } = run(rules);
    expect(code).toBe(0);
    expect(output.outs).toEqual([
      "#9: no .sourcery.yaml on the branch it goes into, and no run or review of Sourcery's on it, so Sourcery does not review the repository.",
      "Nothing of Sourcery's to wait for: hand off on the author's review and the checks.",
    ]);
  });

  it.each([
    [
      "a run of Sourcery's still going on the head",
      [],
      [{ id: 1, app: { slug: "sourcery-ai" }, conclusion: null }],
      1,
      "#9 at bbbbbbb: no review.",
    ],
    ["a full review of Sourcery's", [apiReview(HEAD, FULL)], [], 0, "#9 at bbbbbbb: full review."],
    [
      "only another app's run on the head",
      [],
      [{ id: 2, app: { slug: "other-app" }, conclusion: "success" }],
      0,
      "#9: no .sourcery.yaml on the branch it goes into, and no run or review of Sourcery's on it, so Sourcery does not review the repository.",
    ],
  ])("judges a repository without .sourcery.yaml that has %s", (_, reviews, runs, code, first) => {
    const rules = pull(reviews as string[], [], runs);
    rules[6] = [["contents/.sourcery.yaml"], failed("gh: Not Found (HTTP 404)")];
    const result = run(rules);
    expect(result.code).toBe(code);
    expect([...result.output.outs, ...result.output.errs][0]).toBe(first);
  });

  it("judges a repository whose settings file is found, though Sourcery has not run on it", () => {
    const { code, output } = run(pull([]));
    expect(code).toBe(1);
    expect(output.errs[0]).toBe("#9 at bbbbbbb: no review.");
  });

  it("reads Sourcery's settings at the base commit when the base branch is gone", () => {
    const rules = pull([]);
    rules[6] = [
      ["contents/.sourcery.yaml?ref=main"],
      failed("No commit found for the ref main (HTTP 404)"),
    ];
    rules.push([[`contents/.sourcery.yaml?ref=${BEFORE}`], ok("")]);
    const { gh, calls } = fakeGh(rules);
    // Found there, with no Sourcery run or review, so the file alone sends it to be judged.
    expect(runCommand(["node", "sourcery", "9"], gh, recorder())).toBe(1);
    const settings = calls.filter((call) => call[1]?.includes(".sourcery.yaml"));
    expect(settings.map((call) => call[1])).toEqual([
      "repos/example/project/contents/.sourcery.yaml?ref=main",
      `repos/example/project/contents/.sourcery.yaml?ref=${BEFORE}`,
    ]);
  });

  it("stops when neither the base branch nor its commit can be read", () => {
    const rules = pull([]);
    rules[6] = [[".sourcery.yaml"], failed("No commit found for the ref (HTTP 404)")];
    const { code, output } = run(rules);
    expect([code, output.errs]).toEqual([
      1,
      [
        "Could not read Sourcery's review: the branch the pull request goes into, and its base commit, are gone",
      ],
    ]);
  });

  it("reads Sourcery's settings from the branch the pull request goes into", () => {
    const { gh, calls } = fakeGh(pull([apiReview(HEAD, FULL)]));
    expect(runCommand(["node", "sourcery", "9"], gh, recorder())).toBe(0);
    const read = calls.find((call) => call.some((arg) => arg.includes(".sourcery.yaml")));
    expect(read?.[1]).toBe("repos/example/project/contents/.sourcery.yaml?ref=main");
  });

  it("says why it could not tell whether Sourcery reviews the repository", () => {
    const rules = pull([]);
    rules[6] = [["contents/.sourcery.yaml"], failed("gh: Bad credentials (HTTP 401)")];
    const { code, output } = run(rules);
    expect([code, output.errs]).toEqual([
      1,
      ["Could not read Sourcery's review: gh api failed: gh: Bad credentials (HTTP 401)"],
    ]);
  });

  it("refuses a verdict on a head that moved while it was read", () => {
    const rules = pull([apiReview(HEAD, FULL)]);
    rules[1] = [["pulls/9 --jq .head.sha"], [ok(`${HEAD}\n`), ok(`${"c".repeat(40)}\n`)]];
    expect(run(rules).output.errs).toEqual([
      "Could not read Sourcery's review: the pull request's head moved while it was read; run it again",
    ]);
  });

  it("reads reviews and check-runs page by page, and writes out control characters in file names", () => {
    const reviews = [
      apiReview(BEFORE, FULL),
      apiReview(HEAD, QUICK, "COMMENTED", "2026-12-28T12:00:00Z"),
    ];
    const rules = pull(reviews);
    rules[4] = [
      ["api repos/", "compare/"],
      ok({ status: "ahead", files: [{ filename: "docs/\u001b[31mred.md" }] }),
    ];
    const { gh, calls } = fakeGh(rules);
    const output = recorder();
    runCommand(["node", "sourcery", "9"], gh, output);
    const read = (path: string) => calls.find((call) => call.some((arg) => arg.endsWith(path)));
    expect(read("/reviews")).toContain("--paginate");
    expect(read("/check-runs")).toContain("--paginate");
    expect(output.outs).toContain("  documentation: docs/\\u{1b}[31mred.md");
  });

  it("passes the quick check over code whose every commit since its author rated low", () => {
    const one = "c".repeat(40);
    const two = "d".repeat(40);
    const reviews = [
      apiReview(BEFORE, FULL),
      apiReview(HEAD, QUICK, "COMMENTED", "2026-12-28T12:00:00Z"),
    ];
    const comment = (login: string, body: string) => JSON.stringify({ user: { login }, body });
    const rules = [
      [
        ["api repos/", "compare/"],
        ok({ status: "ahead", files: [{ filename: "src/a.ts" }], total_commits: 2 }),
      ],
      [["compare/", ".commits[]"], ok(`["${one}",1]\n["${two}",1]\n`)],
      [
        ["issues/9/comments"],
        ok(
          [
            comment("author", `Risk: low for ${one}: a test\nRisk: low for ${two}: a typo`),
            comment("someone", `Risk: high for ${two}: says so`),
            JSON.stringify({ user: null, body: null }),
          ].join("\n")
        ),
      ],
      ...pull(reviews),
    ] as Rule[];
    const { gh, calls } = fakeGh(rules);
    const output = recorder();
    expect(runCommand(["node", "sourcery", "9"], gh, output)).toBe(0);
    expect(output.outs).toEqual(expect.arrayContaining(["  low: ccccccc", "  low: ddddddd"]));
    const range = calls.find((call) => call.join(" ").includes(".commits[]"));
    expect(range?.join(" ")).toContain(`compare/${BEFORE}...${HEAD}?per_page=100`);
    // Pages that repeat a commit do not make up for one never listed.
    const repeated = [
      [["compare/", ".commits[]"], ok(`["${one}",1]\n["${one}",1]\n`)],
      ...rules,
    ] as Rule[];
    expect(run(repeated).code).toBe(1);
    const high = [
      [["issues/9/comments"], ok(comment("author", `Risk: high for ${two}: logic`))],
      ...rules,
    ] as Rule[];
    expect(run(high).code).toBe(1);
    const reader = [[["collaborators/author/permission"], ok("read\n")], ...rules] as Rule[];
    const unreadErrs = run(reader).output.errs;
    expect(unreadErrs).toContain(
      "Ratings not read: the author, author, cannot write to the repository."
    );
    // Ratings not read list no commit, under any label.
    const listsNone = (errs: string[]) =>
      errs.every(
        (line) =>
          !line.startsWith("Commits since") &&
          ![one, two].some((id) => line.includes(id.slice(0, 7)))
      );
    expect(listsNone(unreadErrs)).toBe(true);
    const unread = [
      [["collaborators/author/permission"], failed("gh: Not Found (HTTP 404)")],
      ...rules,
    ] as Rule[];
    expect(run(unread).output.errs).toContain(
      "Ratings not read: the author, author, has a permission GitHub did not say."
    );
    // A comparison with more commits than GitHub listed is not read as rated.
    const truncated = [
      [
        ["api repos/", "compare/"],
        ok({ status: "ahead", files: [{ filename: "src/a.ts" }], total_commits: 300 }),
      ],
      ...rules,
    ] as Rule[];
    expect(run(truncated).output.errs).toContain(
      "Ratings not read: GitHub listed 2 of the 300 commits since the full review."
    );
    // A file no rating may judge needs a full review, however low its commit is rated.
    const config = [
      [
        ["api repos/", "compare/"],
        ok({
          status: "ahead",
          files: [{ filename: "src/a.ts" }, { filename: "biome.json" }],
          total_commits: 2,
        }),
      ],
      ...rules,
    ] as Rule[];
    // No file listed for commits that are there is not read as no change.
    const unlisted = [
      [["api repos/", "compare/"], ok({ status: "ahead", files: [], total_commits: 2 })],
      ...rules,
    ] as Rule[];
    expect(run(unlisted).output.errs).toContain(
      "Changed since the full review of aaaaaaa, and possibly more:"
    );
    const nameless = [[["pulls/9 --jq .user.login"], ok("\n")], ...rules] as Rule[];
    expect(run(nameless).output.errs).toContain(
      "Ratings not read: GitHub named no author's login."
    );
    const merged = [
      [["compare/", ".commits[]"], ok(`["${one}",1]\n["${two}",2]\n`)],
      ...rules,
    ] as Rule[];
    const mergedErrs = run(merged).output.errs;
    expect(mergedErrs).toContain("Ratings not read: a merge came after the full review.");
    expect(listsNone(mergedErrs)).toBe(true);
    const judgedConfig = run(config);
    expect(judgedConfig.code).toBe(1);
    expect(judgedConfig.output.errs).toContain("  code for a full review: biome.json");
  });

  it("judges a renamed file by its old path too", () => {
    const reviews = [
      apiReview(BEFORE, FULL),
      apiReview(HEAD, QUICK, "COMMENTED", "2026-12-28T12:00:00Z"),
    ];
    const rules = pull(reviews);
    rules[4] = [
      ["api repos/", "compare/"],
      ok({ status: "ahead", files: [{ filename: "docs/a.md", previous_filename: "src/a.ts" }] }),
    ];
    const { code, output } = run(rules);
    expect(code).toBe(1);
    expect(output.errs).toContain("  code: src/a.ts");
    expect(output.errs).toContain("  documentation: docs/a.md");
  });

  it("refuses a page of threads that says more follow but not where", () => {
    const rules = pull([apiReview(HEAD, FULL)]);
    const answer = JSON.parse(threadPage([], "C1").stdout);
    answer.data.repository.pullRequest.reviewThreads.pageInfo.endCursor = null;
    rules[5] = [["reviewThreads"], ok(answer)];
    expect(run(rules).output.errs).toEqual([
      "Could not read Sourcery's review: GitHub said more threads follow but not where; read them on GitHub",
    ]);
  });

  it("reads every page of threads", () => {
    const rules = pull([apiReview(HEAD, FULL)]);
    rules[5] = [
      ["reviewThreads"],
      [
        threadPage([thread(true, ["someone"])], "C1"),
        threadPage([thread(false, ["sourcery-ai"])], null),
      ],
    ];
    const { gh, calls } = fakeGh(rules);
    const output = recorder();
    expect(runCommand(["node", "sourcery", "9"], gh, output)).toBe(1);
    expect(output.errs).toContain("1 of Sourcery's threads are unanswered.");
    const pages = calls.filter((call) => call.join(" ").includes("reviewThreads"));
    expect(pages.map((call) => call.includes("after=C1"))).toEqual([false, true]);
  });

  it("refuses to judge an unresolved thread it could not read whole, but not a resolved one", () => {
    const reviews = [apiReview(HEAD, FULL)];
    expect(run(pull(reviews, [thread(false, ["someone"], true)])).output.errs).toEqual([
      "Could not read Sourcery's review: an unresolved thread has more replies than one read holds; read it on GitHub",
    ]);
    expect(run(pull(reviews, [thread(true, ["sourcery-ai"], true)])).code).toBe(0);
  });

  it("refuses a review in no known shape, and a commit id that is none", () => {
    expect(run(pull([apiReview(HEAD, "Hello")])).output.errs).toEqual([
      "Could not read Sourcery's review: Sourcery's review is in no known shape: Hello",
    ]);
    const rules = pull([]);
    rules[1] = [["pulls/9 --jq .head.sha"], ok("not-a-commit\n")];
    expect(run(rules).output.errs).toEqual([
      "Could not read Sourcery's review: GitHub named a commit that is not one: not-a-commit",
    ]);
    const missing = pull([]);
    missing.splice(2, 1);
    expect(run(missing).code).toBe(1);
  });

  it.each([[[]], [["x"]], [["9", "10"]]])("prints its usage for %j", (args) => {
    expect(run([], args).output.errs).toEqual([USAGE]);
  });

  it("runs on this process's arguments", async () => {
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "sourcery"]);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    expect(await startCommand()).toBe(1);
    expect(stderr).toHaveBeenCalledWith(`${USAGE}\n`);
  });
});
