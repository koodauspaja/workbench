/**
 * Unit tests across the three parts, with coverage held at 100% on every
 * metric. A source file in a part counts even when no test imports it. Tests
 * live in each part's own `tests/` folder as `*.test.*`; a test file anywhere
 * else, or named otherwise, does not run, and counts as uncovered source.
 *
 * decisions/011-project-init.md
 */

import { defineConfig } from "vitest/config";

const parts = "{plugin,checks,presets}";
const extensions = "{ts,tsx,mts,cts,js,mjs,cjs}";
const testFiles = `${parts}/tests/**/*.test.${extensions}`;

export default defineConfig({
  test: {
    include: [testFiles],
    coverage: {
      provider: "v8",
      // `lcov` for SonarCloud's analysis in CI.
      reporter: ["text", "json", "lcov"],
      include: [`${parts}/**/*.${extensions}`],
      // Only the tests themselves; a helper beside them is covered like source,
      // and a file named otherwise, such as `.spec.ts`, fails as uncovered.
      exclude: [testFiles],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});

console.log("probe: a failing required check must block the merge");
