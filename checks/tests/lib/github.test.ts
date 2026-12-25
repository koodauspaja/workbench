/**
 * Reading GitHub's API: the token only when set, and a failed answer thrown.
 *
 * decisions/021-issue-checkbox-check.md
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { GITHUB_API, githubReader } from "../../lib/github.ts";

const HEADERS = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("githubReader", () => {
  it("reads GitHub with the token, when one is set", async () => {
    const fetch = vi.fn(async () => new Response('{"ok":1}'));
    vi.stubGlobal("fetch", fetch);
    expect(await githubReader("t")("/repos/a/b")).toEqual({ ok: 1 });
    expect(fetch).toHaveBeenCalledWith(`${GITHUB_API}/repos/a/b`, {
      headers: { ...HEADERS, Authorization: "Bearer t" },
      signal: expect.any(AbortSignal),
    });
  });

  it("sends no token when none is set", async () => {
    const fetch = vi.fn(async () => new Response("{}"));
    vi.stubGlobal("fetch", fetch);
    await githubReader(undefined)("/repos/a/b");
    expect(fetch).toHaveBeenCalledWith(`${GITHUB_API}/repos/a/b`, {
      headers: HEADERS,
      signal: expect.any(AbortSignal),
    });
  });

  it("throws on an answer that is not a success", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    await expect(githubReader(undefined)("/repos/a/b")).rejects.toThrow(
      "GitHub answered 404 for /repos/a/b"
    );
  });
});
