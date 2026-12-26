/**
 * Reading GitHub's REST API over HTTPS, for the checks that read issues and
 * pull requests.
 *
 * decisions/021-issue-checkbox-check.md
 */

import type { ReadJson } from "./command.ts";
import { fetchJson } from "./http.ts";

/**
 * GitHub's REST API.
 *
 * decisions/021-issue-checkbox-check.md
 */
export const GITHUB_API = "https://api.github.com";

/**
 * Reads one JSON answer from GitHub, sending the token only when one is set: a
 * public repository needs none. A status other than success throws, and so
 * does an answer that takes too long, so something unread never reads as
 * something empty.
 *
 * decisions/021-issue-checkbox-check.md
 * decisions/039-api-timeout.md
 */
export function githubReader(token: string | undefined): ReadJson {
  return (path) =>
    fetchJson("GitHub", `${GITHUB_API}${path}`, path, {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    });
}
