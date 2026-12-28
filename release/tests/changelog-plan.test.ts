/**
 * The version rules, one case each, and the changelog entries they write.
 *
 * decisions/027-release-tool.md
 * decisions/052-release-apps.md
 */

import { describe, expect, it } from "vitest";
import {
  addEntry,
  bumpOf,
  type Change,
  changelogEntry,
  changeOf,
  entryOf,
  isPreReleaseId,
  isReleaseCommit,
  isReleaseVersion,
  nextVersion,
} from "../changelog-plan.ts";
import { parseVersion, type Version } from "../version.ts";

/**
 * A version the test knows is one.
 *
 * decisions/027-release-tool.md
 */
const v = (text: string) => parseVersion(text) as Version;

/**
 * The changes of commits with these subjects and no body.
 *
 * decisions/027-release-tool.md
 */
const changes = (...subjects: string[]) =>
  subjects.map((subject) => changeOf({ subject, body: "" }));

describe("changeOf", () => {
  it.each([
    ["feat: add a check (#12)", "feature", "Add a check", 12],
    ["fix(gate): read every page (#13)", "fix", "Read every page", 13],
    ["chore: tidy the setup docs", "other", "Tidy the setup docs", null],
    ["docs: say how to start (#3) (#14)", "other", "Say how to start", 14],
    ["feat!: drop the old command (#15)", "breaking", "Drop the old command", 15],
    ["refactor(api)!: rename a field", "breaking", "Rename a field", null],
    ["Update the readme", "other", "Update the readme", null],
    [
      "feat:no space is no conventional commit",
      "other",
      "Feat:no space is no conventional commit",
      null,
    ],
  ])("reads %j as %s", (subject, kind, description, pull) => {
    const issues = subject.includes("(#3)") ? [3] : [];
    expect(changeOf({ subject, body: "" })).toEqual({ kind, description, pull, issues });
  });

  it("takes a breaking change from the body's footer, whatever the type", () => {
    const body = "Why.\n\nBREAKING CHANGE: the command is renamed";
    expect(changeOf({ subject: "chore: rename the command", body }).kind).toBe("breaking");
    expect(changeOf({ subject: "fix: x", body: "BREAKING-CHANGE: y" }).kind).toBe("breaking");
  });

  it("never counts a dependency update as a feature or a fix, but still as breaking", () => {
    expect(changes("feat(deps): update a library", "fix(deps): pin it").map((c) => c.kind)).toEqual(
      ["other", "other"]
    );
    expect(changeOf({ subject: "feat(deps)!: update a library's major", body: "" }).kind).toBe(
      "breaking"
    );
  });
});

describe("isReleaseCommit", () => {
  it.each([
    ["chore: release app 0.1.0", true],
    ["chore: release a 1.0.0, b 0.2.0-rc.1 and c 2.0.0+build.1 (#9)", true],
    ["chore: release each part on a version bump (#26)", false],
    ["chore: release", false],
    ["fix: release app 0.1.0", false],
  ])("reads %j as the release tool's own: %s", (subject, own) => {
    expect(isReleaseCommit({ subject, body: "" })).toBe(own);
  });
});

describe("bumpOf", () => {
  it("raises the major for a breaking change from 1.0.0 on", () => {
    expect(bumpOf(changes("feat!: x", "feat: y"), v("1.4.2"))).toEqual({
      bump: "major",
      reasons: ["1 breaking change(s)"],
    });
  });

  it("raises the minor for a breaking change below 1.0.0", () => {
    expect(bumpOf(changes("fix!: x"), v("0.4.2"))).toEqual({
      bump: "minor",
      reasons: ["1 breaking change(s)", "below 1.0.0 a breaking change raises the minor"],
    });
  });

  it("raises the minor for a feature", () => {
    expect(bumpOf(changes("feat: x", "fix: y"), v("1.0.0")).bump).toBe("minor");
  });

  it("raises the patch for anything else", () => {
    expect(bumpOf(changes("fix: x", "chore: y", "nonsense"), v("1.0.0"))).toEqual({
      bump: "patch",
      reasons: ["no feature or breaking change: 1 fix(es), 2 other"],
    });
  });
});

describe("nextVersion", () => {
  it("starts a part never released at 0.1.0, whatever its commits, or at the version it names", () => {
    expect(nextVersion(null, changes("feat!: x"))).toEqual({
      version: "0.1.0",
      reasons: ["the first release is 0.1.0"],
    });
    expect(nextVersion(null, changes("fix: x"), null, "1.0.0").version).toBe("1.0.0");
  });

  it("raises the latest release", () => {
    expect(nextVersion(v("0.1.2"), changes("feat: x")).version).toBe("0.2.0");
    expect(nextVersion(v("0.1.2"), changes("chore: x")).reasons).toContain("patch from 0.1.2");
  });

  it("numbers a pre-release after those of the same version already released", () => {
    const released = [
      v("0.1.2"),
      v("0.2.0-rc.1"),
      v("0.2.0-rc.2"),
      v("0.2.0-beta.7"),
      v("0.3.0-rc.9"),
    ];
    expect(nextVersion(v("0.1.2"), changes("feat: x"), { id: "rc", released })).toEqual({
      version: "0.2.0-rc.3",
      reasons: ["1 feature(s)", "minor from 0.1.2", "pre-release rc.3 of 0.2.0"],
    });
    expect(nextVersion(null, [], { id: "beta", released: [] }).version).toBe("0.1.0-beta.1");
  });

  it("ignores pre-releases numbered otherwise", () => {
    const released = [v("0.2.0-rc"), v("0.2.0-rc.x"), v("0.2.0-rc.1.1")];
    expect(nextVersion(v("0.1.0"), changes("feat: x"), { id: "rc", released }).version).toBe(
      "0.2.0-rc.1"
    );
  });
});

describe("isPreReleaseId and isReleaseVersion", () => {
  it("takes a word as an identifier, never a number", () => {
    expect(isPreReleaseId("rc")).toBe(true);
    expect(isPreReleaseId("beta-2")).toBe(true);
    expect(isPreReleaseId("1")).toBe(false);
    expect(isPreReleaseId("rc.1")).toBe(false);
  });

  it("takes any version but the placeholder", () => {
    expect(isReleaseVersion("0.1.0")).toBe(true);
    expect(isReleaseVersion("0.0.0")).toBe(false);
    expect(isReleaseVersion("next")).toBe(false);
  });
});

describe("changelogEntry", () => {
  it("lists the changes by kind, breaking first, each linking its pull request", () => {
    const listed: Change[] = changes(
      "chore: tidy (#4)",
      "feat: add (#5)",
      "fix: mend",
      "feat!: drop (#6)"
    );
    expect(changelogEntry("1.0.0", "2026-12-25", listed, "example/project")).toBe(
      [
        "## 1.0.0 (2026-12-25)",
        "",
        "### Breaking changes",
        "",
        "- Drop ([#6](https://github.com/example/project/pull/6))",
        "",
        "### Features",
        "",
        "- Add ([#5](https://github.com/example/project/pull/5))",
        "",
        "### Fixes",
        "",
        "- Mend",
        "",
        "### Other changes",
        "",
        "- Tidy ([#4](https://github.com/example/project/pull/4))",
        "",
      ].join("\n")
    );
  });

  it("links an issue the subject names before its pull request", () => {
    expect(
      changelogEntry("1.0.0", "2026-12-25", changes("fix: mend (#3) (#7)"), "example/project")
    ).toContain(
      "- Mend ([#3](https://github.com/example/project/issues/3), [#7](https://github.com/example/project/pull/7))"
    );
  });

  it("says so when no commit changed the part", () => {
    expect(changelogEntry("0.1.0", "2026-12-25", [], "example/project")).toBe(
      "## 0.1.0 (2026-12-25)\n\nNo commit changed this part.\n"
    );
  });
});

describe("addEntry and entryOf", () => {
  const first = changelogEntry(
    "0.1.0",
    "2026-12-20",
    changes("feat: start (#1)"),
    "example/project"
  );
  const second = changelogEntry(
    "0.1.1",
    "2026-12-25",
    changes("fix: mend (#2)"),
    "example/project"
  );

  it("starts a changelog, then puts each entry above the newest", () => {
    const started = addEntry(null, first, "@example/app");
    expect(
      started.startsWith("# Changelog\n\nThe releases of `@example/app`, newest first.\n\n## 0.1.0")
    ).toBe(true);
    const grown = addEntry(started, second, "@example/app");
    expect(grown.indexOf("## 0.1.1")).toBeLessThan(grown.indexOf("## 0.1.0"));
    expect(grown).toContain("- Mend ([#2](https://github.com/example/project/pull/2))\n\n## 0.1.0");
  });

  it("adds below a changelog that has no entry yet", () => {
    expect(addEntry("# Changes\n\nNone yet.\n\n", first, "x")).toBe(
      `# Changes\n\nNone yet.\n\n${first}`
    );
  });

  it("finds a version's entry, its heading left out, and no other version's", () => {
    const changelog = addEntry(addEntry(null, first, "x"), second, "x");
    expect(entryOf(changelog, "0.1.1")).toBe(
      "### Fixes\n\n- Mend ([#2](https://github.com/example/project/pull/2))"
    );
    expect(entryOf(changelog, "0.1.0")).toBe(
      "### Features\n\n- Start ([#1](https://github.com/example/project/pull/1))"
    );
    expect(entryOf(changelog, "0.1")).toBeNull();
  });
});
