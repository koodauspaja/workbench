/**
 * The plugin's `open-issue` command's entry point does nothing when only imported.
 *
 * decisions/053-plugin.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const stderr = vi.spyOn(process.stderr, "write");
  await import("../open-issue.ts");
  expect(stderr).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  stderr.mockRestore();
});
