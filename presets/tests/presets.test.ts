/**
 * Proves the shared presets catch what they promise, by running Biome and
 * TypeScript with them on small files in a folder of their own, as an app that
 * extends them would. Each failure is matched by its rule's name, because a
 * broken config fails too.
 *
 * decisions/011-project-init.md
 */

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");
const folders: string[] = [];

/**
 * Writes `files` to a new folder that extends the tool's preset, and runs the
 * tool there. A file in `files` replaces the folder's own of the same name.
 *
 * decisions/011-project-init.md
 */
function run(tool: "biome" | "tsc", files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "preset-"));
  folders.push(dir);
  symlinkSync(join(root, "node_modules"), join(dir, "node_modules"));
  let args: string[];
  if (tool === "biome") {
    // The preset reads .gitignore through git, so the folder is a repository.
    spawnSync("git", ["init", "-q"], { cwd: dir });
    const config = { extends: [join(root, "presets/biome-base.json")] };
    writeFileSync(join(dir, "biome.json"), JSON.stringify(config));
    args = ["check", "--colors=off", ...Object.keys(files)];
  } else {
    const config = { extends: join(root, "presets/tsconfig-base.json") };
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify(config));
    writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
    args = ["--noEmit", "-p", "."];
  }
  for (const [name, text] of Object.entries(files)) writeFileSync(join(dir, name), text);
  const result = spawnSync(join(root, "node_modules/.bin", tool), args, { cwd: dir });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

afterEach(() => {
  for (const dir of folders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

const helper = 'export const b = "b";\n\nexport type T = string;\n';
const clean =
  'import { argv } from "node:process";\n\nimport { b } from "./b.ts";\n\nexport const a: string = argv[0] ?? b;\n';

describe("biome-base.json", () => {
  it("passes code that follows it", () => {
    expect(run("biome", { "a.ts": clean, "b.ts": helper })).toMatchObject({ status: 0 });
  });

  it.each([
    ["lint/suspicious/noConsole", 'console.log("x");\n'],
    ["lint/suspicious/noExplicitAny", "export const x: any = 1;\n"],
    ["lint/style/noNonNullAssertion", "export const f = (s?: string): string => s!;\n"],
    ["lint/correctness/noUnusedVariables", "const unused = 1;\n\nexport {};\n"],
    ["a.ts format", "export const q = 'single';\n"],
  ])("reports %s", (rule, text) => {
    const result = run("biome", { "a.ts": text });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain(rule);
  });

  it("reports an import cycle, type imports included", () => {
    const result = run("biome", {
      "a.ts": 'import type { B } from "./b.ts";\n\nexport type A = B;\n',
      "b.ts": 'import type { A } from "./a.ts";\n\nexport type B = A | string;\n',
    });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("lint/suspicious/noImportCycles");
  });
});

describe("tsconfig-base.json", () => {
  it("passes code that follows it, importing Node's types and a .ts file", () => {
    expect(run("tsc", { "a.ts": clean, "b.ts": helper })).toMatchObject({ status: 0 });
  });

  it.each([
    [
      "TS2835",
      "an import Node cannot resolve",
      'import { b } from "./b";\n\nexport const a = b;\n',
    ],
    ["TS2322", "an unchecked index", "const xs: number[] = [];\nexport const n: number = xs[0];\n"],
    [
      "TS2375",
      "undefined for an optional property",
      "export const o: { a?: string } = { a: undefined };\n",
    ],
    [
      "TS7030",
      "a path that returns nothing",
      "export function f(x: boolean) {\n  if (x) return 1;\n}\n",
    ],
    ["TS6133", "an unused local", "export function f() {\n  const unused = 1;\n}\n"],
    ["TS7006", "an implicit any", "export const f = (x) => x;\n"],
    ["TS1294", "an enum, which Node cannot strip", "export enum E {\n  A,\n}\n"],
    [
      "TS1484",
      "a type imported as a value",
      'import { T } from "./b.ts";\n\nexport const t: T = "t";\n',
    ],
  ])("reports %s, %s", (code, _what, text) => {
    const result = run("tsc", { "a.ts": text, "b.ts": helper });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain(code);
  });

  it('needs `"type": "module"`, since without it every import is refused', () => {
    const result = run("tsc", { "a.ts": clean, "b.ts": helper, "package.json": "{}" });
    expect(result.status).not.toBe(0);
    expect(result.output).toContain("TS1295");
  });
});
