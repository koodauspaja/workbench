/**
 * The shared base of every check: concluding a verdict, the process's streams,
 * and running only when started as a command.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  conclude,
  isEntryPoint,
  type Output,
  processOutput,
  runWhenMain,
} from "../../lib/command.ts";

/**
 * An output that keeps what was written, by stream.
 *
 * decisions/019-strict-sonar-gate.md
 */
function recorder(): Output & { outs: string[]; errs: string[] } {
  const outs: string[] = [];
  const errs: string[] = [];
  return { outs, errs, out: (line) => outs.push(line), err: (line) => errs.push(line) };
}

afterEach(() => {
  vi.restoreAllMocks();
  process.exitCode = undefined;
});

describe("conclude", () => {
  it("writes a passing verdict to out and exits 0", async () => {
    const output = recorder();
    expect(await conclude(output, "x", async () => ({ passed: true, lines: ["fine"] }))).toBe(0);
    expect(output).toMatchObject({ outs: ["fine"], errs: [] });
  });

  it("writes a failing verdict to err and exits 1", async () => {
    const output = recorder();
    expect(await conclude(output, "x", async () => ({ passed: false, lines: ["bad"] }))).toBe(1);
    expect(output).toMatchObject({ outs: [], errs: ["bad"] });
  });

  it.each([
    [new Error("timed out"), "Could not read: timed out"],
    ["a string", "Could not read: a string"],
  ])("fails, saying why, when the check throws %s", async (thrown, line) => {
    const output = recorder();
    const code = await conclude(output, "Could not read", () => Promise.reject(thrown));
    expect(code).toBe(1);
    expect(output.errs).toEqual([line]);
  });
});

describe("processOutput", () => {
  it("writes a line to stdout and to stderr", () => {
    const stdout = vi.spyOn(process.stdout, "write").mockReturnValue(true);
    const stderr = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    processOutput().out("a");
    processOutput().err("b");
    expect(stdout).toHaveBeenCalledWith("a\n");
    expect(stderr).toHaveBeenCalledWith("b\n");
  });
});

describe("isEntryPoint", () => {
  it.each([
    [["node", "checks/sonar-gate.ts"], true],
    [["node", "/home/x/workbench/checks/sonar-gate.ts"], true],
    [["node", "C:\\x\\workbench\\checks\\sonar-gate.ts"], true],
    [["node", "/tmp/not-checks/sonar-gate.ts"], false],
    [["node", "vitest"], false],
    [["node"], false],
  ])("%j started checks/sonar-gate.ts: %s", (argv, started) => {
    expect(isEntryPoint(argv, "checks/sonar-gate.ts")).toBe(started);
  });
});

describe("runWhenMain", () => {
  it("starts the command and sets its exit code when started on the script", async () => {
    const start = vi.fn(async () => 3);
    runWhenMain(["node", "checks/x.ts"], "checks/x.ts", start);
    await vi.waitFor(() => expect(process.exitCode).toBe(3));
    expect(start).toHaveBeenCalledOnce();
  });

  it("does nothing when the file is only imported", () => {
    const start = vi.fn(async () => 3);
    runWhenMain(["node", "vitest"], "checks/x.ts", start);
    expect(start).not.toHaveBeenCalled();
    expect(process.exitCode).toBeUndefined();
  });
});
