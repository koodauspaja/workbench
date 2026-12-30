/**
 * What the plugin's tests share: GitHub's CLI stood in for, answering each call
 * by the first rule its arguments match and keeping every call, and an output
 * that keeps what was written.
 *
 * decisions/053-plugin.md
 */

import type { Output } from "../../shared/command.ts";
import type { Ran } from "../../shared/process.ts";
import type { Gh } from "../github.ts";

/**
 * A success printing `value`, as JSON unless it is a string.
 *
 * decisions/053-plugin.md
 */
export function ok(value: unknown): Ran {
  return {
    ok: true,
    stdout: typeof value === "string" ? value : JSON.stringify(value),
    stderr: "",
  };
}

/**
 * A failure saying `stderr`.
 *
 * decisions/053-plugin.md
 */
export function failed(stderr: string): Ran {
  return { ok: false, stdout: "", stderr };
}

/**
 * A rule: when every string in `match` appears in the call's arguments,
 * joined, answer `answer`, or the next of its answers each time.
 *
 * decisions/053-plugin.md
 */
export type Rule = [match: string[], answer: Ran | Ran[]];

/**
 * A stand-in CLI following `rules`, and the calls and inputs it was given.
 *
 * decisions/053-plugin.md
 * decisions/073-new-project-github.md
 */
export function fakeGh(rules: Rule[]): {
  gh: Gh;
  calls: string[][];
  inputs: (string | undefined)[];
} {
  const calls: string[][] = [];
  const inputs: (string | undefined)[] = [];
  const gh: Gh = (args, input) => {
    calls.push([...args]);
    inputs.push(input);
    const joined = args.join(" ");
    const rule = rules.find(([match]) => match.every((part) => joined.includes(part)));
    if (rule === undefined) return failed(`no rule for: ${joined}`);
    const [, answer] = rule;
    if (!Array.isArray(answer)) return answer;
    return (answer.length > 1 ? answer.shift() : answer[0]) as Ran;
  };
  return { gh, calls, inputs };
}

/**
 * An output that keeps what was written, by stream.
 *
 * decisions/053-plugin.md
 */
export function recorder(): Output & { outs: string[]; errs: string[] } {
  const outs: string[] = [];
  const errs: string[] = [];
  return { outs, errs, out: (line) => outs.push(line), err: (line) => errs.push(line) };
}

/**
 * A board's `Status` field with every status, its option ids the statuses'
 * initials.
 *
 * decisions/053-plugin.md
 */
export const STATUS_FIELD = {
  id: "F1",
  options: ["Backlog", "Ready", "In Progress", "In Review", "Done"].map((name) => ({
    id: name.replaceAll(/[^A-Z]/g, ""),
    name,
  })),
};

/**
 * The GraphQL answer for an issue whose cards are in `statuses`, one board each.
 *
 * decisions/053-plugin.md
 */
export function issueCards(...statuses: (string | null)[]): Ran {
  return ok({
    data: {
      repository: {
        issue: {
          id: "I1",
          projectItems: {
            pageInfo: { hasNextPage: false },
            nodes: statuses.map((status, index) => ({
              id: `C${index}`,
              fieldValueByName: status === null ? null : { name: status },
              project: { id: `P${index}`, title: `Board ${index}`, field: STATUS_FIELD },
            })),
          },
        },
      },
    },
  });
}
