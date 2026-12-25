/**
 * Reads a value from `sonar-project.properties`, the file that names a
 * project's SonarCloud key and scope.
 *
 * decisions/019-strict-sonar-gate.md
 */

/**
 * The comma-separated entries of `key`, empty when the key is absent. Reads
 * `key=value` lines, with spaces around `=` allowed and `#` or `!` lines
 * skipped; a value continued onto the next line with `\` is not supported.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function readProperty(properties: string, key: string): string[] {
  for (const raw of properties.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === "" || line.startsWith("#") || line.startsWith("!")) continue;
    const separator = line.indexOf("=");
    if (separator === -1 || line.slice(0, separator).trim() !== key) continue;
    return line
      .slice(separator + 1)
      .split(",")
      .map((entry) => entry.trim())
      .filter((entry) => entry !== "");
  }
  return [];
}
