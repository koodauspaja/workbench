/**
 * The commit-subject check's entry point does nothing when only imported.
 *
 * decisions/020-commit-subject-check.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const stderr = vi.spyOn(process.stderr, "write");
  await import("../commit-subject.ts");
  expect(stderr).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  stderr.mockRestore();
});
