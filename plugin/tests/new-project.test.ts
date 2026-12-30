/**
 * The plugin's `new-project` command's entry point does nothing when only imported.
 *
 * decisions/073-new-project-github.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const stderr = vi.spyOn(process.stderr, "write");
  await import("../new-project.ts");
  expect(stderr).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  stderr.mockRestore();
});
