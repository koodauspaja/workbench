/**
 * Reads what SonarCloud holds for a pull request or for a branch, and fails on
 * anything at all, naming each finding. The reading is passed in, so the tests
 * need no network.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/087-sonar-gate-branch.md
 */

import { existsSync, readFileSync } from "node:fs";
import {
  conclude,
  type Output,
  processOutput,
  type ReadJson,
  type Verdict,
} from "../shared/command.ts";
import { fetchJson } from "../shared/http.ts";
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
 * set: a public project needs none. A status other than success throws, and
 * so does an answer that takes too long.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/039-api-timeout.md
 */
export function sonarReader(token: string | undefined): ReadJson {
  return (path) =>
    fetchJson(
      "SonarCloud",
      `${SONARCLOUD}${path}`,
      path,
      token ? { Authorization: `Bearer ${token}` } : {}
    );
}

/**
 * Reads a scope's issues, its hotspots in both review statuses and its
 * duplication, and judges them. For a branch at a commit, the analysed commit
 * is read before and after, so a newer analysis's findings are never judged as its.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/087-sonar-gate-branch.md
 */
export async function checkGate(
  scope: SonarScope,
  project: string,
  read: ReadJson
): Promise<Verdict> {
  const atCommit = "branch" in scope && scope.revision !== undefined;
  const branch = "branch" in scope ? scope.branch : "";
  const analysed = atCommit
    ? analysedRevision(await read(paths.analysis(project, branch)))
    : undefined;
  const issues = issueFindings(await read(paths.issues(project, scope)));
  const hotspots: Findings = { total: 0, lines: [] };
  for (const status of HOTSPOT_STATUSES) {
    const found = hotspotFindings(await read(paths.hotspots(project, scope, status)));
    hotspots.total += found.total;
    hotspots.lines.push(...found.lines);
  }
  const duplicated = duplicatedLines(await read(paths.duplication(project, scope)), scope);
  if (atCommit && analysedRevision(await read(paths.analysis(project, branch))) !== analysed) {
    throw new Error(`SonarCloud analysed ${branch} again while this read it; run it again`);
  }
  return verdict(scope, { issues, hotspots, duplicated, analysed });
}

/**
 * The command: arguments, environment and `sonar-project.properties`, `null`
 * when there is none, in; an exit code out.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/033-publish-checks.md
 * decisions/087-sonar-gate-branch.md
 */
export function runGate(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  properties: string | null,
  output: Output,
  reader: (token: string | undefined) => ReadJson = sonarReader
): Promise<number> {
  const scope = scopeFromArguments(argv.slice(2));
  if (scope === null) {
    output.err("Usage: koodauspaja-sonar-gate <pull request number | branch [commit]>");
    return Promise.resolve(1);
  }
  if (properties === null) {
    output.err("No sonar-project.properties here: run it from the project's root");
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
 * decisions/033-publish-checks.md
 */
export function startGate(): Promise<number> {
  const file = "sonar-project.properties";
  const properties = existsSync(file) ? readFileSync(file, "utf8") : null;
  return runGate(process.argv, process.env, properties, processOutput());
}
