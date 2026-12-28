/**
 * Each part in `release-parts.json` names the shared files its code reaches,
 * no more and no fewer, so a part releases when, and only when, one changes.
 *
 * decisions/058-shared-paths.md
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "../..");

/**
 * The TypeScript files under `folder`, its tests and its build left out.
 *
 * decisions/058-shared-paths.md
 */
function sources(folder: string): string[] {
  return readdirSync(join(root, folder), { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".ts") && !/(^|\/)(tests|dist|node_modules)\//.test(path))
    .map((path) => join(folder, path));
}

/**
 * The shared files `files` import, directly or through one another.
 *
 * decisions/058-shared-paths.md
 */
function reached(files: string[]): string[] {
  const found = new Set<string>();
  const queue = [...files];
  for (let file = queue.shift(); file !== undefined; file = queue.shift()) {
    for (const [, target] of readFileSync(join(root, file), "utf8").matchAll(/from "(\.[^"]+)"/g)) {
      const path = relative(root, resolve(root, dirname(file), target as string));
      if (path.startsWith("shared/") && !found.has(path)) queue.push(path);
      if (path.startsWith("shared/")) found.add(path);
    }
  }
  return [...found].sort((a, b) => a.localeCompare(b));
}

describe("release-parts.json", () => {
  const { parts } = JSON.parse(readFileSync(join(root, "release-parts.json"), "utf8")) as {
    parts: { folder: string; paths?: string[] }[];
  };

  it.each(parts.map((part) => [part.folder, part]))(
    "lists what %s reaches in shared/",
    (_, part) => {
      const listed = (part.paths ?? []).filter((path) => path.startsWith("shared"));
      expect(listed.sort((a, b) => a.localeCompare(b))).toEqual(reached(sources(part.folder)));
    }
  );
});
