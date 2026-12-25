/**
 * Reading one JSON answer over HTTPS, for the checks that read an API: a status
 * other than success, and an answer that does not arrive in time, both fail.
 *
 * decisions/039-api-timeout.md
 */

/**
 * How long one answer may take, body included, before the read fails: an
 * answer takes well under a second.
 *
 * decisions/039-api-timeout.md
 */
export const ANSWER_LIMIT_MS = 30_000;

/**
 * Fetches `url` and reads its JSON, failing with what `service` answered, or
 * that it did not answer `path` within `limitMs`.
 *
 * decisions/039-api-timeout.md
 */
export async function fetchJson(
  service: string,
  url: string,
  path: string,
  headers: Record<string, string>,
  limitMs = ANSWER_LIMIT_MS
): Promise<unknown> {
  try {
    const response = await fetch(url, { headers, signal: AbortSignal.timeout(limitMs) });
    if (!response.ok) throw new Error(`${service} answered ${response.status} for ${path}`);
    return await response.json();
  } catch (error) {
    if (error instanceof DOMException && error.name === "TimeoutError") {
      throw new Error(`${service} did not answer ${path} within ${limitMs / 1000} seconds`);
    }
    throw error;
  }
}
