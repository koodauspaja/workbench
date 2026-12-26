/**
 * Reads a pull request's body and the issues it closes, and fails while a box
 * on one is neither ticked nor explained. The reading is passed in, so the
 * tests need no network.
 *
 * decisions/021-issue-checkbox-check.md
 */

import {
  conclude,
  type Output,
  processOutput,
  type ReadJson,
  type Verdict,
} from "../shared/command.ts";
import { githubReader } from "../shared/github.ts";
import {
  bareBoxes,
  closedIssues,
  type IssueRef,
  type IssueVerdict,
  issueName,
  judge,
} from "./issue-boxes-plan.ts";

/**
 * How to run the check.
 *
 * decisions/021-issue-checkbox-check.md
 */
export const USAGE = [
  "Usage: koodauspaja-issue-boxes <pull request number>",
  "with GITHUB_REPOSITORY=owner/name, and GH_TOKEN or GITHUB_TOKEN for a private one.",
];

/**
 * A repository as `owner/name`, neither part only dots, so it stays one path
 * on the API.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function isRepository(name: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(name) && !name.split("/").some((part) => /^\.+$/.test(part));
}

/**
 * An issue's or a pull request's body; one with no description has an empty
 * one. An answer with no body at all throws.
 *
 * decisions/021-issue-checkbox-check.md
 */
async function bodyOf(ref: IssueRef, read: ReadJson): Promise<string> {
  if (!isRepository(ref.repository)) throw new Error(`${ref.repository} is not a repository`);
  const answer = await read(`/repos/${ref.repository}/issues/${ref.number}`);
  const body = (answer as { body?: unknown } | null)?.body;
  if (body === null) return "";
  if (typeof body !== "string") throw new Error(`GitHub sent no body for ${issueName(ref, "")}`);
  return body;
}

/**
 * The whole check, from a pull request to a verdict. One that closes no issue
 * passes.
 *
 * decisions/021-issue-checkbox-check.md
 */
export async function checkBoxes(
  pull: number,
  repository: string,
  read: ReadJson
): Promise<Verdict> {
  const pullBody = await bodyOf({ repository, number: pull }, read);
  const verdicts: IssueVerdict[] = [];
  for (const issue of closedIssues(pullBody, repository)) {
    verdicts.push({ issue, bare: bareBoxes(await bodyOf(issue, read)) });
  }
  return judge(verdicts, repository);
}

/**
 * The command: arguments and environment in, an exit code out.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function runCheck(
  argv: readonly string[],
  env: Readonly<Record<string, string | undefined>>,
  output: Output,
  reader: (token: string | undefined) => ReadJson = githubReader
): Promise<number> {
  const [number, ...extra] = argv.slice(2);
  const pull = Number(number);
  const repository = env.GITHUB_REPOSITORY ?? "";
  if (!/^[1-9]\d*$/.test(number ?? "") || extra.length > 0 || !isRepository(repository)) {
    for (const line of USAGE) output.err(line);
    return Promise.resolve(1);
  }
  // `||`: an exported but empty token is no token.
  const token = env.GH_TOKEN || env.GITHUB_TOKEN || undefined;
  return conclude(output, `Could not check the boxes on #${pull}`, () =>
    checkBoxes(pull, repository, reader(token))
  );
}

/**
 * Runs the command on this process's arguments, environment and streams.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function startCheck(): Promise<number> {
  return runCheck(process.argv, process.env, processOutput());
}
