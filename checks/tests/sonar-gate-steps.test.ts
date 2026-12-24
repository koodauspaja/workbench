/**
 * The Sonar gate's reading and its command, with SonarCloud's answers given
 * by the test.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Output, ReadJson } from "../lib/command.ts";
import {
  checkGate,
  isAncestor,
  runGate,
  SONARCLOUD,
  sonarReader,
  startGate,
} from "../sonar-gate-steps.ts";

const commit = "c".repeat(40);
const empty = {
  issues: { total: 0, issues: [] },
  hotspots: { paging: { total: 0 }, hotspots: [] },
};
const noDuplication = { component: { measures: [{ metric: "duplicated_lines", value: "0" }] } };
const prDuplication = {
  component: { measures: [{ metric: "new_duplicated_lines", periods: [{ value: "0" }] }] },
};

/**
 * A reader answering each path by its first matching key, and keeping the
 * paths it was asked for.
 *
 * decisions/019-strict-sonar-gate.md
 */
function answering(answers: Record<string, unknown[] | unknown>): ReadJson & { asked: string[] } {
  const asked: string[] = [];
  const queues = new Map(
    Object.entries(answers).map(([key, value]) => [
      key,
      Array.isArray(value) ? [...value] : [value],
    ])
  );
  const read = async (path: string) => {
    asked.push(path);
    const key = [...queues.keys()].find((candidate) => path.includes(candidate));
    const queue = key === undefined ? undefined : queues.get(key);
    if (queue === undefined) throw new Error(`no answer for ${path}`);
    return queue.length > 1 ? queue.shift() : queue[0];
  };
  return Object.assign(read, { asked });
}

/**
 * An output that keeps what was written.
 *
 * decisions/019-strict-sonar-gate.md
 */
function recorder(): Output & { outs: string[]; errs: string[] } {
  const outs: string[] = [];
  const errs: string[] = [];
  return { outs, errs, out: (line) => outs.push(line), err: (line) => errs.push(line) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sonarReader", () => {
  it("reads SonarCloud with the token, when one is set", async () => {
    const fetch = vi.fn(async () => new Response('{"ok":1}'));
    vi.stubGlobal("fetch", fetch);
    expect(await sonarReader("t")("/api/x")).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledWith(`${SONARCLOUD}/api/x`, {
      headers: { Authorization: "Bearer t" },
    });
  });

  it("sends no token when none is set", async () => {
    const fetch = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await sonarReader(undefined)("/api/x");
    expect(fetch).toHaveBeenCalledWith(`${SONARCLOUD}/api/x`, { headers: {} });
  });

  it("throws on an answer that is not a success", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(sonarReader(undefined)("/api/x")).rejects.toThrow(
      "SonarCloud answered 404 for /api/x"
    );
  });
});

describe("checkGate", () => {
  it("reads issues, both hotspot statuses and duplication for a pull request", async () => {
    const read = answering({
      "issues/search": empty.issues,
      "hotspots/search": empty.hotspots,
      measures: prDuplication,
    });
    expect((await checkGate({ pullRequest: 7 }, "p", read)).passed).toBe(true);
    expect(read.asked.map((path) => path.split("?")[0])).toEqual([
      "/api/issues/search",
      "/api/hotspots/search",
      "/api/hotspots/search",
      "/api/measures/component",
    ]);
  });

  it("adds both review statuses' hotspots together", async () => {
    const one = {
      paging: { total: 1 },
      hotspots: [
        {
          component: "p:a.ts",
          ruleKey: "r",
          securityCategory: "c",
          status: "TO_REVIEW",
          message: "m",
        },
      ],
    };
    const read = answering({
      "issues/search": empty.issues,
      "hotspots/search": [one, one],
      measures: prDuplication,
    });
    const judged = await checkGate({ pullRequest: 7 }, "p", read);
    expect(judged.passed).toBe(false);
    expect(judged.lines).toContain("Security hotspots: 2");
  });

  it("judges main at a commit when the analysis is of it, before and after", async () => {
    const analysis = { analyses: [{ revision: commit }] };
    const read = answering({
      project_analyses: analysis,
      "issues/search": empty.issues,
      "hotspots/search": empty.hotspots,
      measures: noDuplication,
    });
    expect((await checkGate({ branch: "main", revision: commit }, "p", read)).passed).toBe(true);
    expect(read.asked.filter((path) => path.includes("project_analyses"))).toHaveLength(2);
  });

  it("throws when main is analysed again while it reads", async () => {
    const read = answering({
      project_analyses: [
        { analyses: [{ revision: commit }] },
        { analyses: [{ revision: "d".repeat(40) }] },
      ],
      "issues/search": empty.issues,
      "hotspots/search": empty.hotspots,
      measures: noDuplication,
    });
    await expect(checkGate({ branch: "main", revision: commit }, "p", read)).rejects.toThrow(
      "analysed main again"
    );
  });

  it.each([
    [true, "a later commit than"],
    [false, "an earlier commit than"],
    [undefined, "cannot tell which came first"],
  ])("says whether a different analysed commit is later (%s)", async (later, says) => {
    const read = answering({
      project_analyses: { analyses: [{ revision: "d".repeat(40) }] },
      "issues/search": empty.issues,
      "hotspots/search": empty.hotspots,
      measures: noDuplication,
    });
    const ancestry = vi.fn(() => later);
    const judged = await checkGate({ branch: "main", revision: commit }, "p", read, ancestry);
    expect(ancestry).toHaveBeenCalledWith(commit, "d".repeat(40));
    expect(judged.passed).toBe(false);
    expect(judged.lines[1]).toContain(says);
  });

  it("reads no analysis for main without a commit", async () => {
    const read = answering({
      "issues/search": empty.issues,
      "hotspots/search": empty.hotspots,
      measures: noDuplication,
    });
    await checkGate({ branch: "main" }, "p", read);
    expect(read.asked.some((path) => path.includes("project_analyses"))).toBe(false);
  });
});

describe("isAncestor", () => {
  it("tells an earlier commit from a later one in a repository's history", () => {
    const dir = mkdtempSync(join(tmpdir(), "ancestry-"));
    const git = (...args: string[]) =>
      spawnSync(
        "git",
        ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
        {
          encoding: "utf8",
        }
      ).stdout.trim();
    try {
      git("init", "-q");
      git("commit", "-q", "--allow-empty", "-m", "one");
      const first = git("rev-parse", "HEAD");
      git("commit", "-q", "--allow-empty", "-m", "two");
      const second = git("rev-parse", "HEAD");
      const cwd = process.cwd();
      process.chdir(dir);
      try {
        expect(isAncestor(first, second)).toBe(true);
        expect(isAncestor(second, first)).toBe(false);
        expect(isAncestor(first, "f".repeat(40))).toBeUndefined();
      } finally {
        process.chdir(cwd);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("runGate", () => {
  const properties = "sonar.projectKey=p\n";
  const clean = () =>
    answering({
      "issues/search": empty.issues,
      "hotspots/search": empty.hotspots,
      measures: prDuplication,
    });

  it("passes a clean pull request, passing on a set token", async () => {
    const output = recorder();
    const reader = vi.fn((_token: string | undefined) => clean());
    expect(
      await runGate(["node", "g", "7"], { SONAR_TOKEN: "t" }, properties, output, reader)
    ).toBe(0);
    expect(reader).toHaveBeenCalledWith("t");
    expect(output.outs[0]).toBe("SonarCloud, pull request #7:");
  });

  it("reads an empty token as none", async () => {
    const reader = vi.fn((_token: string | undefined) => clean());
    await runGate(["node", "g", "7"], { SONAR_TOKEN: "" }, properties, recorder(), reader);
    expect(reader).toHaveBeenCalledWith(undefined);
  });

  it("fails with its usage on arguments it cannot read", async () => {
    const output = recorder();
    expect(await runGate(["node", "g", "seven"], {}, properties, output)).toBe(1);
    expect(output.errs[0]).toMatch(/^Usage:/);
  });

  it("fails when sonar-project.properties names no project", async () => {
    const output = recorder();
    expect(await runGate(["node", "g", "7"], {}, "", output)).toBe(1);
    expect(output.errs).toEqual(["sonar-project.properties names no sonar.projectKey"]);
  });

  it("fails, saying so, when SonarCloud cannot be read", async () => {
    const output = recorder();
    const reader = () => answering({});
    expect(await runGate(["node", "g", "7"], {}, properties, output, reader)).toBe(1);
    expect(output.errs[0]).toMatch(/^Could not read SonarCloud for pull request #7: no answer for/);
  });
});

describe("startGate", () => {
  it("runs on this process's arguments, environment, properties file and streams", async () => {
    vi.stubGlobal(
      "fetch",
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes("issues")
              ? empty.issues
              : url.includes("hotspots")
                ? empty.hotspots
                : noDuplication
          )
        )
    );
    vi.spyOn(process, "argv", "get").mockReturnValue(["node", "checks/sonar-gate.ts", "main"]);
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    expect(await startGate()).toBe(0);
    expect(stdout).toHaveBeenCalledWith("SonarCloud, main:\n");
  });
});
