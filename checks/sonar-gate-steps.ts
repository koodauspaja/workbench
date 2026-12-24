/**
 * Reads what SonarCloud holds for a pull request or for `main`, and fails on
 * anything at all, naming each finding. The reading is passed in, so the tests
 * need no network.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  conclude,
  type Output,
  processOutput,
  type ReadJson,
  type Verdict,
} from "./lib/command.ts";
import { readProperty } from "./lib/sonar-properties.ts";
import {
  analysedRevision,
  duplicatedLines,
  type Findings,
  HOTSPOT_STATUSES,
  hotspotFindings,
  issueFindings,
  paths,
  type SonarScope,
  scopeFromArguments,
  scopeName,
  verdict,
} from "./sonar-gate-plan.ts";

/**
 * SonarCloud's address.
 *
 * decisions/019-strict-sonar-gate.md
 */
export const SONARCLOUD = "https://sonarcloud.io";

/**
 * Reads one JSON answer from SonarCloud, sending the token only when one is
 * set: a public project needs none. A status other than success throws.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function sonarReader(token: string | undefined): ReadJson {
  return async (path) => {
    const response = await fetch(`${SONARCLOUD}${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) throw new Error(`SonarCloud answered ${response.status} for ${path}`);
    return response.json();
  };
}

/**
 * Whether `earlier` is an ancestor of `later` in this checkout's history;
 * undefined when git cannot tell, as for a commit pushed after the checkout.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function isAncestor(earlier: string, later: string): boolean | undefined {
  const { status } = spawnSync("git", [
    "merge-base",
    "--is-ancestor",
    "--end-of-options",
    earlier,
    later,
  ]);
  if (status === 0) return true;
  return status === 1 ? false : undefined;
}

/**
 * Reads a scope's issues, its hotspots in both review statuses and its
 * duplication, and judges them. For `main` at a commit, the analysed commit is
 * read before and after, so a newer analysis's findings are never judged as its.
 *
 * decisions/019-strict-sonar-gate.md
 */
export async function checkGate(
  scope: SonarScope,
  project: string,
  read: ReadJson,
  ancestry: (earlier: string, later: string) => boolean | undefined = isAncestor
): Promise<Verdict> {
  const revision = "branch" in scope ? scope.revision : undefined;
  const atCommit = revision !== undefined;
  const analysed = atCommit ? analysedRevision(await read(paths.analysis(project))) : undefined;
  const issues = issueFindings(await read(paths.issues(project, scope)));
  const hotspots: Findings = { total: 0, lines: [] };
  for (const status of HOTSPOT_STATUSES) {
    const found = hotspotFindings(await read(paths.hotspots(project, scope, status)));
    hotspots.total += found.total;
    hotspots.lines.push(...found.lines);
  }
  const duplicated = duplicatedLines(await read(paths.duplication(project, scope)), scope);
  if (atCommit && analysedRevision(await read(paths.analysis(project))) !== analysed) {
    throw new Error("SonarCloud analysed main again while this read it; run it again");
  }
  const analysedLater =
    revision !== undefined && analysed !== undefined && analysed !== revision
      ? ancestry(revision, analysed)
      : undefined;
  return verdict(scope, { issues, hotspots, duplicated, analysed, analysedLater });
}

/**
 * The command: arguments, environment and `sonar-project.properties` in, an
 * exit code out.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function runGate(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  properties: string,
  output: Output,
  reader: (token: string | undefined) => ReadJson = sonarReader
): Promise<number> {
  const scope = scopeFromArguments(argv.slice(2));
  if (scope === null) {
    output.err("Usage: node checks/sonar-gate.ts <pull request number | main [commit]>");
    return Promise.resolve(1);
  }
  const [project] = readProperty(properties, "sonar.projectKey");
  if (project === undefined) {
    output.err("sonar-project.properties names no sonar.projectKey");
    return Promise.resolve(1);
  }
  // `||`: an exported but empty token is no token.
  return conclude(output, `Could not read SonarCloud for ${scopeName(scope)}`, () =>
    checkGate(scope, project, reader(env.SONAR_TOKEN || undefined))
  );
}

/**
 * Runs the command on this process's arguments, environment, properties file
 * and streams.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function startGate(): Promise<number> {
  return runGate(
    process.argv,
    process.env,
    readFileSync("sonar-project.properties", "utf8"),
    processOutput()
  );
}
