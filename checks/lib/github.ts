/**
 * Reading GitHub's REST API over HTTPS, for the checks that read issues and
 * pull requests.
 *
 * decisions/021-issue-checkbox-check.md
 */

import type { ReadJson } from "./command.ts";

/**
 * GitHub's REST API.
 *
 * decisions/021-issue-checkbox-check.md
 */
export const GITHUB_API = "https://api.github.com";

/**
 * Reads one JSON answer from GitHub, sending the token only when one is set: a
 * public repository needs none. A status other than success throws, so
 * something unread never reads as something empty.
 *
 * decisions/021-issue-checkbox-check.md
 */
export function githubReader(token: string | undefined): ReadJson {
  return async (path) => {
    const response = await fetch(`${GITHUB_API}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
    if (!response.ok) throw new Error(`GitHub answered ${response.status} for ${path}`);
    return response.json();
  };
}
