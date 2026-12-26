/**
 * The release settings a project keeps in `release-parts.json` at its root:
 * its repository, the branch releases are made from, and its parts. Each part
 * names its folder; the rest has defaults that suit a part with a
 * `package.json` in its folder.
 *
 * decisions/027-release-tool.md
 */

/**
 * The settings file's name, at the repository's root.
 *
 * decisions/027-release-tool.md
 */
export const SETTINGS_FILE = "release-parts.json";

/**
 * One part, with every default filled in.
 *
 * decisions/027-release-tool.md
 */
export interface PartSettings {
  /** Where the part lives, its `CHANGELOG.md` included. */
  folder: string;
  /** The manifest holding its name and version. */
  manifest: string;
  /** The paths whose commits count towards its next release. */
  paths: string[];
  /** Paths among those whose commits do not, such as its tests. */
  exclude: string[];
  /** Put before the version to make its tag; `null` for `<name>--v`. */
  tagPrefix: string | null;
}

/**
 * The whole file, read.
 *
 * decisions/027-release-tool.md
 */
export interface Settings {
  repository: string;
  branch: string;
  parts: PartSettings[];
}

/**
 * A path inside the repository: relative, `/`-separated, with no empty, `.`
 * or `..` segment and nothing git would read as an option or a pattern.
 *
 * decisions/027-release-tool.md
 */
export function isRepositoryPath(path: string): boolean {
  return (
    /^[\w.@-]+(?:\/[\w.@-]+)*$/.test(path) &&
    !path.startsWith("-") &&
    !path.split("/").some((segment) => /^\.+$/.test(segment))
  );
}

/**
 * A branch name git and GitHub both take, never starting with `-`.
 *
 * decisions/027-release-tool.md
 */
function isBranch(name: string): boolean {
  return /^\w[\w./-]*$/.test(name) && !name.includes("..") && !name.endsWith("/");
}

/**
 * A repository as `owner/name`, neither part only dots.
 *
 * decisions/027-release-tool.md
 */
export function isRepository(name: string): boolean {
  return /^[\w.-]+\/[\w.-]+$/.test(name) && !name.split("/").some((part) => /^\.+$/.test(part));
}

/**
 * A record read from JSON, or `null` when the value is not one.
 *
 * decisions/027-release-tool.md
 */
function recordOf(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * The settings a part may have.
 *
 * decisions/027-release-tool.md
 */
const PART_KEYS = new Set(["folder", "manifest", "paths", "exclude", "tagPrefix"]);

/**
 * The settings the file may have at its top.
 *
 * decisions/027-release-tool.md
 */
const SETTINGS_KEYS = new Set(["repository", "branch", "parts"]);

/**
 * A list of repository paths, `fallback` when it is left out; throws, naming
 * `where`, on anything else.
 *
 * decisions/027-release-tool.md
 */
function pathsOf(value: unknown, fallback: string[], where: string): string[] {
  if (value === undefined) return fallback;
  if (
    !Array.isArray(value) ||
    !value.every((path) => typeof path === "string" && isRepositoryPath(path))
  ) {
    throw new Error(`${where} must be a list of paths inside the repository`);
  }
  return value as string[];
}

/**
 * One part's settings with its defaults: the manifest `<folder>/package.json`,
 * the paths the folder alone, nothing excluded, and the tag `<name>--v`.
 *
 * decisions/027-release-tool.md
 */
function partOf(value: unknown, index: number): PartSettings {
  const where = `parts[${index}]`;
  const part = recordOf(value);
  if (part === null) throw new Error(`${where} must be an object`);
  const unknown = Object.keys(part).filter((key) => !PART_KEYS.has(key));
  if (unknown.length > 0) throw new Error(`${where} has no setting ${unknown.join(", ")}`);
  const { folder, manifest, tagPrefix } = part;
  if (typeof folder !== "string" || !isRepositoryPath(folder)) {
    throw new Error(`${where}.folder must be a folder inside the repository`);
  }
  if (manifest !== undefined && (typeof manifest !== "string" || !isRepositoryPath(manifest))) {
    throw new Error(`${where}.manifest must be a file inside the repository`);
  }
  if (tagPrefix !== undefined && (typeof tagPrefix !== "string" || !/^[\w.-]*$/.test(tagPrefix))) {
    throw new Error(`${where}.tagPrefix must be letters, digits, dots, hyphens or underscores`);
  }
  const paths = pathsOf(part.paths, [folder], `${where}.paths`);
  // No path would count every commit in the repository as the part's.
  if (paths.length === 0) throw new Error(`${where}.paths must list at least one path`);
  return {
    folder,
    manifest: manifest ?? `${folder}/package.json`,
    paths,
    exclude: pathsOf(part.exclude, [], `${where}.exclude`),
    tagPrefix: tagPrefix ?? null,
  };
}

/**
 * The settings in `text`, defaults filled in; throws, saying what is wrong, on
 * anything it cannot read, so a mistyped setting never releases the wrong way.
 *
 * decisions/027-release-tool.md
 */
export function parseSettings(text: string): Settings {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${SETTINGS_FILE} is not JSON: ${(error as Error).message}`);
  }
  const settings = recordOf(parsed);
  if (settings === null) throw new Error(`${SETTINGS_FILE} must hold an object`);
  const unknown = Object.keys(settings).filter((key) => !SETTINGS_KEYS.has(key));
  if (unknown.length > 0) throw new Error(`${SETTINGS_FILE} has no setting ${unknown.join(", ")}`);
  const { repository, branch = "main", parts } = settings;
  if (typeof repository !== "string" || !isRepository(repository)) {
    throw new Error(`${SETTINGS_FILE}: repository must be owner/name`);
  }
  if (typeof branch !== "string" || !isBranch(branch)) {
    throw new Error(`${SETTINGS_FILE}: branch must be a branch name`);
  }
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error(`${SETTINGS_FILE}: parts must list at least one part`);
  }
  const read = parts.map((part, index) => partOf(part, index));
  const folders = read.map((part) => part.folder);
  const repeated = folders.find((folder, index) => folders.indexOf(folder) !== index);
  if (repeated !== undefined) throw new Error(`${SETTINGS_FILE}: ${repeated} is listed twice`);
  return { repository, branch, parts: read };
}
