# 052 — The release tool releases an app

Issue #52. Miikka asked that the organisation's apps release with the tool,
changing it as needed, and agreed its size on 2026-12-27: "size agreed, go
ahead with #52". It overrides three rows of `decisions/027-release-tool.md`:
versions only in manifests, the release pull request always a commit of the
tool's, and tags made by `git tag` alone.

## Decisions

| Decision | Why |
|---|---|
| A part may take its version from its tags, `versionFrom: "tags"`; its manifest gives only its name and is never written | An app is deployed, not published: one version for the whole app, held where a deploy can already name it, the tag on the commit production reports. A second copy in a manifest is one more thing to keep in step |
| `promoteTo` names a release branch; the release pull request is then the main branch itself, opened into it, with the versions and notes in its body and nothing committed; it is merged with a merge commit | Production deploys from the release branch, so the release is the promotion, reviewed and gated there. A merge commit keeps the released commit's hash from the main branch, so the commit production reports is one that exists on it |
| Promotion and versions in tags go together: a tag-only part needs `promoteTo`, and `promoteTo` needs every part tag-only | Promoted, the tool commits nothing, so no manifest could take a version; committed, a tag-only version has nothing on the branch to mark that it was approved. Each pairing alone has no safe meaning, so the settings refuse it |
| `koodauspaja-release`, promoted, computes each part's version at the merge from its commits since its latest tag, as the pull request planned; a tag of the part already on the commit is the version, so a rerun finishes it | The same commits give the same version, so the pull request and the release agree without storing the version anywhere. Taking the tag on the commit first keeps a rerun from planning past its own tag |
| It refuses, promoted, to release a commit the release branch does not hold, by ancestry, not by the workflow's branch name | A release run on the wrong branch, or on a machine where no workflow names the branch, would otherwise tag main branch commits nobody promoted |
| A promoted release is planned from the tags merged into the release branch as well as those of the main branch | The tag goes on the release branch's merge commit, the commit production runs, which the main branch never holds; the commits from that tag to the main branch are exactly what is new. A hotfix's tag, on the release branch alone, counts the same way |
| `--check`, promoted, fails the release pull request while its body is not the one the merge would now give | The pull request's head is the main branch itself, so a merge into it while the release is open changes what the merge releases; a body nobody rebuilt would show a version the release then does not take |
| A promoted release takes no pre-release | Its version is computed again at the merge from tags alone, and nothing there says which pre-release was planned |
| `labels: { except }` labels the release pull request with the labels of the issues its commits name, directly or through a pull request closing them, all but the kinds listed; a number that is neither contributes nothing, and any other failure stops the release | The labels say which parts of an app a release touches without reading every subject, and they are what GitHub filters by. A denylist keeps every label added later. A release labelled from an answer that could not be read would say less than it should without anything failing |
| `board: { project, status }` puts the release pull request on a board, the board read before anything is opened | A project that tracks its releases on its board keeps doing so. A board whose status cannot be found then leaves no release opened and unfiled |
| `parts[].firstVersion` names a part's first release's version, 0.1.0 by default; that release lists the part's whole history | Whether a first release is 0.x or 1.0.0 is a statement about stability, not a fact of the commits. The first release is where a reader can least tell what it holds |
| `.` is a part's folder or path for the whole repository, its manifest `package.json` and its changelog `CHANGELOG.md` at the top | An app is the whole repository. git reads `:(top)` with an empty path as the top; `:(top).` matches nothing |
| Every tag is annotated, made as GitHub's Actions bot in a workflow, where git has no identity of its own, and as git's own elsewhere | An annotated tag records who made it and when, which a lightweight one does not. The bot's noreply address names no person |
| A changelog line links each issue its subject names, then the pull request a squash merge appends | The issue says why the work happened, the pull request how it landed; a reader wants both, and neither needs looking up |
| A whole-repository part is reported as "the repository" | A bare `.` before each line of the release's output says nothing |
