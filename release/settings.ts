/**
 * The release settings a project keeps in `release-parts.json` at its root:
 * its repository, the branch releases are made from, and its parts. Each part
 * names its folder; the rest has defaults that suit a part with a
 * `package.json` in its folder. A project that promotes its main branch into a
 * release branch says so, and its parts take their versions from their tags.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { parseVersion } from "./version.ts";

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
 * decisions/052-release-apps.md
 */
export interface PartSettings {
  /** Where the part lives, `.` for the whole repository. */
  folder: string;
  /** The manifest holding its name, and its version unless that is in its tags. */
  manifest: string;
  /** Its changelog, `CHANGELOG.md` in its folder. */
  changelog: string;
  /** The paths whose commits count towards its next release. */
  paths: string[];
  /** Paths among those whose commits do not, such as its tests. */
  exclude: string[];
  /** Put before the version to make its tag; `null` for `<name>--v`. */
  tagPrefix: string | null;
  /** Where its version lives: its manifest, or its latest tag. */
  versionFrom: "manifest" | "tags";
  /** Its first release's version. */
  firstVersion: string;
}

/**
 * The whole file, read.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export interface Settings {
  repository: string;
  branch: string;
  /** The branch releases are promoted into, `null` when the tool commits them. */
  promoteTo: string | null;
  /** The labels the release pull request never takes from its issues; `null` for none. */
  labelsExcept: string[] | null;
  /** The board and status the release pull request is put in, `null` for none. */
  board: { owner: string; number: number; status: string } | null;
  parts: PartSettings[];
}

/**
 * A path inside the repository: relative, `/`-separated, with no empty, `.`
 * or `..` segment and nothing git would read as an option or a pattern; or
 * `.` alone, the whole repository.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function isRepositoryPath(path: string): boolean {
  if (path === ".") return true;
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
 * decisions/052-release-apps.md
 */
const PART_KEYS = new Set([
  "folder",
  "manifest",
  "paths",
  "exclude",
  "tagPrefix",
  "versionFrom",
  "firstVersion",
]);

/**
 * The settings the file may have at its top.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
const SETTINGS_KEYS = new Set(["repository", "branch", "promoteTo", "labels", "board", "parts"]);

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
 * decisions/052-release-apps.md
 */
function partOf(value: unknown, index: number): PartSettings {
  const where = `parts[${index}]`;
  const part = recordOf(value);
  if (part === null) throw new Error(`${where} must be an object`);
  const unknown = Object.keys(part).filter((key) => !PART_KEYS.has(key));
  if (unknown.length > 0) throw new Error(`${where} has no setting ${unknown.join(", ")}`);
  const { folder, manifest, tagPrefix, versionFrom = "manifest", firstVersion = "0.1.0" } = part;
  if (typeof folder !== "string" || !isRepositoryPath(folder)) {
    throw new Error(`${where}.folder must be a folder inside the repository`);
  }
  if (manifest !== undefined && (typeof manifest !== "string" || !isRepositoryPath(manifest))) {
    throw new Error(`${where}.manifest must be a file inside the repository`);
  }
  if (tagPrefix !== undefined && (typeof tagPrefix !== "string" || !/^[\w.-]*$/.test(tagPrefix))) {
    throw new Error(`${where}.tagPrefix must be letters, digits, dots, hyphens or underscores`);
  }
  if (versionFrom !== "manifest" && versionFrom !== "tags") {
    throw new Error(`${where}.versionFrom must be manifest or tags`);
  }
  // The placeholder is never released, and build metadata orders nothing.
  const unusable =
    typeof firstVersion !== "string" || firstVersion === "0.0.0" || firstVersion.includes("+");
  if (unusable || parseVersion(firstVersion)?.pre.length !== 0) {
    throw new Error(`${where}.firstVersion must be a version, such as 1.0.0`);
  }
  const paths = pathsOf(part.paths, [folder], `${where}.paths`);
  // No path would count every commit in the repository as the part's.
  if (paths.length === 0) throw new Error(`${where}.paths must list at least one path`);
  return {
    folder,
    manifest: manifest ?? inFolder(folder, "package.json"),
    changelog: inFolder(folder, "CHANGELOG.md"),
    paths,
    exclude: pathsOf(part.exclude, [], `${where}.exclude`),
    tagPrefix: tagPrefix ?? null,
    versionFrom,
    firstVersion,
  };
}

/**
 * `file` in `folder`, the repository's top for `.`.
 *
 * decisions/052-release-apps.md
 */
function inFolder(folder: string, file: string): string {
  return folder === "." ? file : `${folder}/${file}`;
}

/**
 * The board the release pull request is put on, `owner/number` and a status;
 * throws on anything else.
 *
 * decisions/052-release-apps.md
 */
function boardOf(value: unknown): Settings["board"] {
  if (value === undefined) return null;
  const { project, status } = recordOf(value) ?? {};
  const found = typeof project === "string" ? /^([\w.-]+)\/(\d+)$/.exec(project) : null;
  if (found === null || typeof status !== "string" || status === "") {
    throw new Error(`${SETTINGS_FILE}: board must name a project, owner/number, and a status`);
  }
  return { owner: found[1] as string, number: Number(found[2]), status };
}

/**
 * The settings in `text`, defaults filled in; throws, saying what is wrong, on
 * anything it cannot read, so a mistyped setting never releases the wrong way.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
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
  const { repository, branch = "main", promoteTo = null, labels, parts } = settings;
  if (typeof repository !== "string" || !isRepository(repository)) {
    throw new Error(`${SETTINGS_FILE}: repository must be owner/name`);
  }
  if (typeof branch !== "string" || !isBranch(branch)) {
    throw new Error(`${SETTINGS_FILE}: branch must be a branch name`);
  }
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error(`${SETTINGS_FILE}: parts must list at least one part`);
  }
  if (
    promoteTo !== null &&
    (typeof promoteTo !== "string" || !isBranch(promoteTo) || promoteTo === branch)
  ) {
    throw new Error(`${SETTINGS_FILE}: promoteTo must be a branch other than ${branch}`);
  }
  const except = recordOf(labels)?.except;
  if (
    labels !== undefined &&
    (!Array.isArray(except) || !except.every((label) => typeof label === "string"))
  ) {
    throw new Error(`${SETTINGS_FILE}: labels must list the labels it leaves out, as except`);
  }
  const read = parts.map((part, index) => partOf(part, index));
  // Promoted, the tool commits nothing, so no manifest can take a version; committed, a tag-only version has nothing to mark its release.
  const mismatched = read.find((part) => (part.versionFrom === "tags") !== (promoteTo !== null));
  if (mismatched !== undefined) {
    throw new Error(
      `${SETTINGS_FILE}: ${mismatched.folder} takes its version from its ${mismatched.versionFrom}, which needs promoteTo ${promoteTo === null ? "set" : "unset"}`
    );
  }
  const folders = read.map((part) => part.folder);
  const repeated = folders.find((folder, index) => folders.indexOf(folder) !== index);
  if (repeated !== undefined) throw new Error(`${SETTINGS_FILE}: ${repeated} is listed twice`);
  return {
    repository,
    branch,
    promoteTo,
    labelsExcept: labels === undefined ? null : (except as string[]),
    board: boardOf(settings.board),
    parts: read,
  };
}
