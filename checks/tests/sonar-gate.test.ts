/**
 * The Sonar gate's entry point does nothing when only imported.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await import("../sonar-gate.ts");
  expect(fetch).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  vi.unstubAllGlobals();
});
