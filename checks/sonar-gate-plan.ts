/**
 * What SonarCloud must hold for a pull request, or for `main` at a commit, to
 * pass: nothing at all. Which answers to ask for, how to read them, and the
 * findings to name. Pure; the requests are in `sonar-gate-steps.ts`.
 *
 * decisions/019-strict-sonar-gate.md
 */

import type { Verdict } from "./lib/command.ts";

/**
 * A pull request, or `main`, optionally at the commit its analysis must be of.
 *
 * decisions/019-strict-sonar-gate.md
 */
export type SonarScope = { pullRequest: number } | { branch: "main"; revision?: string };

/**
 * Every issue SonarCloud holds, those accepted or marked false positive in its
 * interface included: a waiver belongs in `sonar-project.properties`, with its
 * reason.
 *
 * decisions/019-strict-sonar-gate.md
 */
export const ISSUE_STATUSES = "OPEN,CONFIRMED,ACCEPTED,FALSE_POSITIVE";

/**
 * A hotspot's two review statuses, each asked for by name: one marked safe in
 * the interface is a waiver too, and the search's default may leave it out.
 *
 * decisions/019-strict-sonar-gate.md
 */
export const HOTSPOT_STATUSES = ["TO_REVIEW", "REVIEWED"] as const;

/**
 * The most findings of a kind one answer lists; a count beyond is still told.
 *
 * decisions/019-strict-sonar-gate.md
 */
export const PAGE_SIZE = 500;

/**
 * The query, with the scope it reads.
 *
 * decisions/019-strict-sonar-gate.md
 */
function scoped(query: Record<string, string>, scope: SonarScope): string {
  const params = new URLSearchParams(query);
  if ("pullRequest" in scope) params.set("pullRequest", String(scope.pullRequest));
  else params.set("branch", scope.branch);
  return params.toString();
}

/**
 * The paths to read for a scope.
 *
 * decisions/019-strict-sonar-gate.md
 */
export const paths = {
  issues: (project: string, scope: SonarScope) =>
    `/api/issues/search?${scoped({ componentKeys: project, issueStatuses: ISSUE_STATUSES, ps: String(PAGE_SIZE) }, scope)}`,
  hotspots: (project: string, scope: SonarScope, status: (typeof HOTSPOT_STATUSES)[number]) =>
    `/api/hotspots/search?${scoped({ projectKey: project, status, ps: String(PAGE_SIZE) }, scope)}`,
  // New duplicated lines for a pull request, all of them for main; new_lines and
  // new_violations tell a count Sonar left out from one that is missing.
  duplication: (project: string, scope: SonarScope) =>
    `/api/measures/component?${scoped({ component: project, metricKeys: `${duplicationMetric(scope)},new_lines,new_violations` }, scope)}`,
  analysis: (project: string) =>
    `/api/project_analyses/search?${new URLSearchParams({ project, branch: "main", ps: "1" }).toString()}`,
};

/**
 * The duplication metric: new lines for a pull request, all lines for `main`.
 *
 * decisions/019-strict-sonar-gate.md
 */
function duplicationMetric(scope: SonarScope): string {
  return "pullRequest" in scope ? "new_duplicated_lines" : "duplicated_lines";
}

/**
 * What the output calls a scope.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function scopeName(scope: SonarScope): string {
  if ("pullRequest" in scope) return `pull request #${scope.pullRequest}`;
  return scope.revision === undefined ? "main" : `main at ${scope.revision.slice(0, 7)}`;
}

/**
 * A kind of finding: how many SonarCloud counts, and a line for each it sent.
 *
 * decisions/019-strict-sonar-gate.md
 */
export interface Findings {
  total: number;
  lines: string[];
}

/**
 * One entry of an answer, read field by field.
 *
 * decisions/019-strict-sonar-gate.md
 */
type Row = Record<string, unknown>;

/**
 * Where a finding is: `project:path/file.ts` and a line become `path/file.ts:12`;
 * with no line, the file.
 *
 * decisions/019-strict-sonar-gate.md
 */
function place(row: Row): string {
  const component = typeof row.component === "string" ? row.component : "?";
  const file = component.slice(component.indexOf(":") + 1);
  return typeof row.line === "number" ? `${file}:${row.line}` : file;
}

/**
 * An answer's list and total, thrown on when either is missing.
 *
 * decisions/019-strict-sonar-gate.md
 */
function rowsOf(answer: unknown, key: "issues" | "hotspots"): { total: number; rows: Row[] } {
  const body = (answer ?? {}) as Row & { paging?: { total?: unknown } };
  const rows = body[key];
  const total = body.total ?? body.paging?.total;
  if (!Array.isArray(rows) || typeof total !== "number") {
    throw new TypeError(`SonarCloud's ${key} answer has no ${key} list and total`);
  }
  return { total, rows: rows as Row[] };
}

/**
 * How a waiver in SonarCloud's interface is named.
 *
 * decisions/019-strict-sonar-gate.md
 */
const WAIVED: Readonly<Record<string, string>> = {
  ACCEPTED: " (accepted in SonarCloud)",
  FALSE_POSITIVE: " (marked false positive in SonarCloud)",
};

/**
 * One line per issue: where, the rule, the message, and any waiver in the
 * interface.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function issueFindings(answer: unknown): Findings {
  const { total, rows } = rowsOf(answer, "issues");
  const lines = rows.map(
    (row) =>
      `  ${place(row)} ${String(row.rule)}${WAIVED[String(row.issueStatus)] ?? ""}: ${String(row.message)}`
  );
  return { total, lines };
}

/**
 * One line per hotspot: where, the rule and category, the message, and its
 * review status with any resolution given in the interface.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function hotspotFindings(answer: unknown): Findings {
  const { total, rows } = rowsOf(answer, "hotspots");
  const lines = rows.map((row) => {
    const review =
      typeof row.resolution === "string"
        ? `${String(row.status)} as ${row.resolution} in SonarCloud`
        : String(row.status);
    return `  ${place(row)} ${String(row.ruleKey)} (${String(row.securityCategory)}, ${review}): ${String(row.message)}`;
  });
  return { total, lines };
}

/**
 * A measure's number: `value` for an overall metric, the first period's for a
 * new-code one. Undefined when not sent, null when sent but not a number.
 *
 * decisions/019-strict-sonar-gate.md
 */
function measure(answer: unknown, metric: string): number | null | undefined {
  const measures = (answer as { component?: { measures?: unknown } } | null)?.component?.measures;
  const found = Array.isArray(measures)
    ? (measures as Row[]).find((candidate) => candidate.metric === metric)
    : undefined;
  if (found === undefined) return undefined;
  const periods = Array.isArray(found.periods) ? (found.periods as Row[]) : [];
  const raw = found.value ?? periods[0]?.value;
  const value = typeof raw === "string" && raw.trim() !== "" ? Number(raw) : Number.NaN;
  return Number.isFinite(value) ? value : null;
}

/**
 * The duplicated-line count. SonarCloud leaves a pull request's out when it
 * changed no line it analyses, which a readable `new_violations` beside no new
 * lines shows; that reads as 0. Missing otherwise, or unreadable, it throws.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function duplicatedLines(answer: unknown, scope: SonarScope): number {
  const metric = duplicationMetric(scope);
  const value = measure(answer, metric);
  if (typeof value === "number") return value;
  const newLines = measure(answer, "new_lines");
  const nothingNew = newLines === undefined || newLines === 0;
  const answered = typeof measure(answer, "new_violations") === "number";
  if (value === undefined && "pullRequest" in scope && nothingNew && answered) return 0;
  throw new TypeError(`SonarCloud's answer has no readable ${metric}`);
}

/**
 * The commit SonarCloud's latest analysis of `main` was of.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function analysedRevision(answer: unknown): string {
  const analyses = (answer as { analyses?: unknown } | null)?.analyses;
  const revision = Array.isArray(analyses) ? (analyses[0] as Row | undefined)?.revision : undefined;
  if (typeof revision !== "string" || !COMMIT.test(revision)) {
    throw new TypeError("SonarCloud names no analysed commit of main");
  }
  return revision;
}

/**
 * What was read for a scope.
 *
 * decisions/019-strict-sonar-gate.md
 */
export interface Report {
  issues: Findings;
  hotspots: Findings;
  duplicated: number;
  analysed?: string | undefined;
  /** Whether the analysed commit came after the one judged, when they differ; undefined when git cannot tell. */
  analysedLater?: boolean | undefined;
}

/**
 * Passes only with no issue, no hotspot and no duplicated line, and for `main`
 * at a commit, an analysis of that commit. Every finding is listed.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function verdict(scope: SonarScope, report: Report): Verdict {
  const lines = [`SonarCloud, ${scopeName(scope)}:`];
  let passed = true;
  if ("branch" in scope && scope.revision !== undefined && report.analysed !== scope.revision) {
    passed = false;
    lines.push(
      laterOrNot(
        report.analysedLater,
        String(report.analysed).slice(0, 7),
        scope.revision.slice(0, 7)
      )
    );
  }
  for (const [name, findings] of [
    ["Issues", report.issues],
    ["Security hotspots", report.hotspots],
  ] as const) {
    // A total that disagrees with the rows sent is read as the larger.
    const count = Math.max(findings.total, findings.lines.length);
    lines.push(`${name}: ${count}`, ...findings.lines);
    if (count > findings.lines.length) lines.push(`  …and ${count - findings.lines.length} more`);
    if (count > 0) passed = false;
  }
  lines.push(`Duplicated lines: ${report.duplicated}`);
  if (report.duplicated > 0) passed = false;
  return { passed, lines };
}

/**
 * A pull request number: decimal digits only, since `Number` also reads `0x10`.
 *
 * decisions/019-strict-sonar-gate.md
 */
/**
 * What to do when main's latest analysis is of another commit, by whether git
 * found that commit later, earlier, or could not tell.
 *
 * decisions/019-strict-sonar-gate.md
 */
function laterOrNot(later: boolean | undefined, analysed: string, judged: string): string {
  if (later === true) {
    return `  Its latest analysis is of ${analysed}, a later commit than ${judged}: that push's gate judges main, and this run can be left.`;
  }
  if (later === false) {
    return `  Its latest analysis is of ${analysed}, an earlier commit than ${judged}: rerun this job, which analyses ${judged} again.`;
  }
  return `  Its latest analysis is of ${analysed}, not ${judged}, and this checkout cannot tell which came first. If \`git merge-base --is-ancestor ${judged} ${analysed}\` succeeds after a fetch, leave this run; if not, rerun it.`;
}

const PULL_REQUEST = /^[1-9]\d*$/;

/**
 * A full commit id.
 *
 * decisions/019-strict-sonar-gate.md
 */
const COMMIT = /^[0-9a-f]{40}$/;

/**
 * The scope the arguments name: a pull request number, or `main` with an
 * optional full commit id. `null` for anything else.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function scopeFromArguments(args: readonly string[]): SonarScope | null {
  const [first, revision, ...rest] = args;
  if (rest.length > 0) return null;
  if (first === "main") {
    if (revision === undefined) return { branch: "main" };
    return COMMIT.test(revision) ? { branch: "main", revision } : null;
  }
  if (first === undefined || revision !== undefined || !PULL_REQUEST.test(first)) return null;
  const pullRequest = Number(first);
  return Number.isSafeInteger(pullRequest) ? { pullRequest } : null;
}
