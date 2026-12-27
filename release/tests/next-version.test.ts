/**
 * The `next-version` command's entry point does nothing when only imported.
 *
 * decisions/027-release-tool.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const stderr = vi.spyOn(process.stderr, "write");
  await import("../next-version.ts");
  expect(stderr).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  stderr.mockRestore();
});
