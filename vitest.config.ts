/**
 * Unit tests across the three parts, with coverage held at 100% on every
 * metric. A source file in a part counts even when no test imports it.
 *
 * decisions/011-project-init.md
 */

import { defineConfig } from "vitest/config";

const parts = "{plugin,checks,presets}";
const extensions = "{ts,mts,cts,js,mjs,cjs}";
const testFiles = `${parts}/**/*.test.${extensions}`;

export default defineConfig({
  test: {
    include: [testFiles],
    // No part has code yet; the first test removes this.
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      // `lcov` for SonarCloud (setup 007).
      reporter: ["text", "json", "lcov"],
      include: [`${parts}/**/*.${extensions}`],
      exclude: [testFiles],
      thresholds: { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
});
