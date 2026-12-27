/**
 * What a part's commits mean for its next release: the change each one makes,
 * the version they lead to, and the changelog entry that lists them. Pure; the
 * commands read the commits.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { type Bump, formatVersion, parseVersion, raise, type Version } from "./version.ts";

/**
 * A commit as `git log` gives it: its subject, and its body, where a breaking
 * change may be declared.
 *
 * decisions/027-release-tool.md
 */
export interface Commit {
  subject: string;
  body: string;
}

/**
 * The kinds of change, in the order a changelog lists them.
 *
 * decisions/027-release-tool.md
 */
export const KINDS = ["breaking", "feature", "fix", "other"] as const;

/**
 * One kind of change.
 *
 * decisions/027-release-tool.md
 */
export type Kind = (typeof KINDS)[number];

/**
 * What one commit changed: its kind, a sentence, the pull request it was
 * merged in, when its subject names one, and the issues it names before it.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export interface Change {
  kind: Kind;
  description: string;
  pull: number | null;
  issues: number[];
}

/**
 * A conventional commit subject: a type, an optional scope, `!` for a
 * breaking change, and the summary.
 *
 * decisions/027-release-tool.md
 */
const CONVENTIONAL = /^(?<type>[a-z]+)(?:\((?<scope>[^)]*)\))?(?<breaking>!)?: (?<summary>.+)$/;

/**
 * The footer that declares a breaking change without `!`.
 *
 * decisions/027-release-tool.md
 */
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE: /m;

/**
 * The scope a dependency update carries, whatever its type.
 *
 * decisions/027-release-tool.md
 */
const DEPENDENCY_SCOPE = "deps";

/**
 * A pull request's number as a squash merge appends it: `(#48)`.
 *
 * decisions/027-release-tool.md
 */
const PULL_REFERENCE = /\(#(\d+)\)/g;

/**
 * A part and its version as a release commit's subject lists them.
 *
 * decisions/027-release-tool.md
 */
const RELEASED = String.raw`[\w.-]+ \d+\.\d+\.\d+[\w.+-]*`;

/**
 * The subject of the release pull request's commit, with the pull request a
 * squash merge appends: `chore: release a 1.0.0 and b 0.2.0-rc.1 (#9)`.
 *
 * decisions/027-release-tool.md
 */
const RELEASE_SUBJECT = new RegExp(
  String.raw`^chore: release ${RELEASED}(?:(?:, | and )${RELEASED})*(?: \(#\d+\))?$`
);

/**
 * Whether a commit is the release tool's own, which changes no part, only
 * says which versions were released.
 *
 * decisions/027-release-tool.md
 */
export function isReleaseCommit(commit: Commit): boolean {
  return RELEASE_SUBJECT.test(commit.subject);
}

/**
 * The change one commit makes. A breaking change is one whatever its type; a
 * dependency update is never a feature or a fix, so another package's release
 * cannot raise this one's minor; anything else, a subject that is no
 * conventional commit too, is another change, never nothing.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function changeOf(commit: Commit): Change {
  const groups = CONVENTIONAL.exec(commit.subject)?.groups;
  const summary = groups?.summary ?? commit.subject;
  const pulls = [...summary.matchAll(PULL_REFERENCE)].map((match) => Number(match[1]));
  const text = summary.replaceAll(PULL_REFERENCE, "").replaceAll(/\s+/g, " ").trim();
  const dependency = groups?.scope === DEPENDENCY_SCOPE;
  let kind: Kind = "other";
  if (groups?.breaking !== undefined || BREAKING_FOOTER.test(commit.body)) kind = "breaking";
  else if (!dependency && groups?.type === "feat") kind = "feature";
  else if (!dependency && groups?.type === "fix") kind = "fix";
  return {
    kind,
    description: text.charAt(0).toUpperCase() + text.slice(1),
    pull: pulls.at(-1) ?? null,
    issues: pulls.slice(0, -1),
  };
}

/**
 * A next version, and why, in the order the rules applied.
 *
 * decisions/027-release-tool.md
 */
export interface NextVersion {
  version: string;
  reasons: string[];
}

/**
 * A pre-release to make instead of a release: its identifier, such as `rc`,
 * and the versions already released, to number it after them.
 *
 * decisions/027-release-tool.md
 */
export interface PreRelease {
  id: string;
  released: Version[];
}

/**
 * A pre-release identifier `--pre` takes: a word, so it never reads as a
 * number.
 *
 * decisions/027-release-tool.md
 */
export function isPreReleaseId(id: string): boolean {
  return /^[a-zA-Z][0-9a-zA-Z-]*$/.test(id);
}

/**
 * Which number the changes raise: a breaking change the major, a feature the
 * minor, anything else the patch; below 1.0.0 a breaking change raises the
 * minor, since 1.0.0 is a decision that the part is stable.
 *
 * decisions/027-release-tool.md
 */
export function bumpOf(changes: Change[], released: Version): { bump: Bump; reasons: string[] } {
  const count = (kind: Kind) => changes.filter((change) => change.kind === kind).length;
  if (count("breaking") > 0) {
    const reason = `${count("breaking")} breaking change(s)`;
    if (released.major === 0) {
      return { bump: "minor", reasons: [reason, "below 1.0.0 a breaking change raises the minor"] };
    }
    return { bump: "major", reasons: [reason] };
  }
  if (count("feature") > 0) return { bump: "minor", reasons: [`${count("feature")} feature(s)`] };
  return {
    bump: "patch",
    reasons: [`no feature or breaking change: ${count("fix")} fix(es), ${count("other")} other`],
  };
}

/**
 * The version after `released`, the latest release, for `changes`; a part
 * never released starts at `first`, 0.1.0 unless its settings name another. A pre-release is the next version with
 * `-<id>.<n>`, `n` one more than any pre-release of it already released.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function nextVersion(
  released: Version | null,
  changes: Change[],
  pre: PreRelease | null = null,
  first = "0.1.0"
): NextVersion {
  let base: Version;
  const reasons: string[] = [];
  if (released === null) {
    base = parseVersion(first) as Version;
    reasons.push(`the first release is ${first}`);
  } else {
    const { bump, reasons: why } = bumpOf(changes, released);
    base = raise(released, bump);
    reasons.push(...why, `${bump} from ${formatVersion(released)}`);
  }
  if (pre === null) return { version: formatVersion(base), reasons };
  const core = formatVersion(base);
  const numbers = pre.released
    .filter((version) => formatVersion({ ...version, pre: [] }) === core)
    .map((version) => version.pre)
    .filter((ids) => ids.length === 2 && ids[0] === pre.id && typeof ids[1] === "number")
    .map((ids) => ids[1] as number);
  const n = Math.max(0, ...numbers) + 1;
  reasons.push(`pre-release ${pre.id}.${n} of ${core}`);
  return { version: formatVersion({ ...base, pre: [pre.id, n] }), reasons };
}

/**
 * The headings a changelog entry lists each kind under.
 *
 * decisions/027-release-tool.md
 */
const HEADINGS: Record<Kind, string> = {
  breaking: "Breaking changes",
  feature: "Features",
  fix: "Fixes",
  other: "Other changes",
};

/**
 * One release's changelog entry: its version and date as the heading, which
 * Renovate finds the entry by, then its changes by kind, breaking changes
 * first, each linking the issues its subject names and its pull request.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */
export function changelogEntry(
  version: string,
  date: string,
  changes: Change[],
  repository: string
): string {
  const sections = KINDS.flatMap((kind) => {
    const link = (number: number, kind: string) =>
      `[#${number}](https://github.com/${repository}/${kind}/${number})`;
    const lines = changes
      .filter((change) => change.kind === kind)
      .map((change) => {
        // A squash merge appends the pull request; an issue the subject names comes before it.
        const links = change.issues.map((issue) => link(issue, "issues"));
        if (change.pull !== null) links.push(link(change.pull, "pull"));
        return links.length === 0
          ? `- ${change.description}`
          : `- ${change.description} (${links.join(", ")})`;
      });
    return lines.length === 0 ? [] : [`### ${HEADINGS[kind]}\n\n${lines.join("\n")}`];
  });
  const body = sections.length === 0 ? "No commit changed this part." : sections.join("\n\n");
  return `## ${version} (${date})\n\n${body}\n`;
}

/**
 * A heading that starts a release's entry, its version first.
 *
 * decisions/027-release-tool.md
 */
const ENTRY_HEADING = /^## (\S+)/;

/**
 * `changelog` with `entry` above its newest one, or a new changelog for
 * `packageName` holding it when there is none yet.
 *
 * decisions/027-release-tool.md
 */
export function addEntry(changelog: string | null, entry: string, packageName: string): string {
  if (changelog === null) {
    return `# Changelog\n\nThe releases of \`${packageName}\`, newest first.\n\n${entry}`;
  }
  const lines = changelog.split("\n");
  const first = lines.findIndex((line) => ENTRY_HEADING.test(line));
  if (first === -1) return `${changelog.trimEnd()}\n\n${entry}`;
  return [...lines.slice(0, first), ...entry.split("\n"), ...lines.slice(first)].join("\n");
}

/**
 * The body of `version`'s entry in `changelog`, its heading left out, or
 * `null` when it has none.
 *
 * decisions/027-release-tool.md
 */
export function entryOf(changelog: string, version: string): string | null {
  const lines = changelog.split("\n");
  const start = lines.findIndex((line) => ENTRY_HEADING.exec(line)?.[1] === version);
  if (start === -1) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => ENTRY_HEADING.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n").trim();
}

/**
 * Whether `text` is a version a release may carry; `0.0.0` is the placeholder
 * an npm package is created with, never a release.
 *
 * decisions/027-release-tool.md
 */
export function isReleaseVersion(text: string): boolean {
  return text !== "0.0.0" && parseVersion(text) !== null;
}
