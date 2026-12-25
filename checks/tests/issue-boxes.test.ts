/**
 * The issue-box check's entry point does nothing when only imported.
 *
 * decisions/021-issue-checkbox-check.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await import("../issue-boxes.ts");
  expect(fetch).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  vi.unstubAllGlobals();
});
