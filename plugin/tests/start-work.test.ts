/**
 * The plugin's `start-work` command's entry point does nothing when only imported.
 *
 * decisions/053-plugin.md
 */

import { expect, it, vi } from "vitest";

it("starts nothing when a test imports it", async () => {
  const stderr = vi.spyOn(process.stderr, "write");
  await import("../start-work.ts");
  expect(stderr).not.toHaveBeenCalled();
  expect(process.exitCode).toBeUndefined();
  stderr.mockRestore();
});
