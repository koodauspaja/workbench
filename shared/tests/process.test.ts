/**
 * Running a program: its exit, its streams, its input, folder and
 * environment, and one that cannot be started.
 *
 * decisions/027-release-tool.md
 */

import { realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { runFile } from "../process.ts";

/**
 * Runs Node on a script.
 *
 * decisions/027-release-tool.md
 */
const node = (script: string, options = {}) => runFile(process.execPath, ["-e", script], options);

describe("runFile", () => {
  it("answers a success with both streams", () => {
    expect(node("process.stdout.write('out'); process.stderr.write('err')")).toEqual({
      ok: true,
      stdout: "out",
      stderr: "err",
    });
  });

  it("answers a failure by its exit code", () => {
    expect(node("process.exit(3)").ok).toBe(false);
  });

  it("passes input, folder and added variables", () => {
    const folder = realpathSync(tmpdir());
    const ran = node(
      "process.stdin.on('data', (d) => process.stdout.write([d, process.cwd(), process.env.ADDED, Boolean(process.env.PATH)].join('|')))",
      { input: "in", cwd: folder, env: { ADDED: "yes" } }
    );
    expect(ran.stdout).toBe(`in|${folder}|yes|true`);
  });

  it("stops a program that takes longer than it may, saying so", () => {
    expect(node("setTimeout(() => {}, 10000)", { timeoutMs: 200 })).toEqual({
      ok: false,
      stdout: "",
      stderr: "stopped after 0.2 seconds with no answer",
    });
  });

  it("answers a program that cannot be started as a failure, saying why", () => {
    expect(runFile("/no/such/program", [])).toEqual({
      ok: false,
      stdout: "",
      stderr: "spawnSync /no/such/program ENOENT",
    });
  });
});
