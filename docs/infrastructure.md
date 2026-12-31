# Infrastructure

What exists, and how it is set. It describes the live system; `docs/setup/` is
the procedure that builds it from zero. A change to any of it updates this
file in the same pull request.

## Repository

`koodauspaja/workbench`, public, default branch `main`.

| Setting | Value | Set in |
|---|---|---|
| Wiki | Off: the documents live in the repository | setup 001 |
| Secret scanning and push protection | On | setup 001 |
| Repository variables | `OWNER_USERNAME` and `COLLABORATOR_USERNAME`, the two people whose pull requests run the workflows | setup 001 |
| Fork pull request workflows | Need approval for every outside contributor | setup 001 |
| Workflow token | Read-only by default; cannot approve pull requests | setup 001 |
| Repository secrets | `SONAR_TOKEN`, for the SonarCloud scan | setup 007 |
| Merge methods | Squash, the usual one, titled by the pull request, and rebase; no merge commits; head branches deleted on merge | setup 005 |
| Branch protection | Ruleset `main` on the default branch, no bypass: no deletion or force push, linear history, a pull request with 0 approvals and its conversations resolved; required checks `CI / Lint, types and unit tests`, `CI / SonarCloud scan`, `Pull request text / Commit messages`, `Pull request text / Issue checkboxes` and `Sourcery review`, each tied to its app, with branches up to date | setups 005, 007 |
| Tag protection | Ruleset `release tags` on tags matching `*--v*`, no bypass: a release tag cannot be moved or deleted; creating one stays open | setup 009 |
| Issue templates | Feature, Chore and Bug. Blank issues off for Read and Triage; Write and above, every member here, still see one marked "Maintainers only", which no setting removes | setup 003 |

The organisation's base permission is admin, so its members have access
without an invitation. It stays admin while the only members are the
maintainers, and is decided again before anyone else is invited
(`decisions/031-base-permission.md`).

## Tooling

Node 26 or later and npm 12 or later, refused otherwise (`engine-strict`); the
exact npm recorded in `packageManager`, which npm does not enforce; CI
installs it (setup 007). Biome and TypeScript run on the presets in `presets/`,
which the root files extend, and a test runs both with the presets to prove
they catch what they promise. Vitest holds coverage at 100% over `plugin/`,
`checks/`, `presets/`, `release/` and `shared/`. `npm run verify` runs lint, types, the unit tests and
a shuffled run (setup 006).

## CI and SonarCloud

`.github/workflows/ci.yml` calls the shared `shared-ci.yml` at the same commit,
with the check commands from source, on pull requests to `main` and pushes to it, for
the two people in the repository variables and Renovate; anyone else's run
fails at its first step. `Lint, types and unit tests` installs the npm in
`packageManager` and runs `npm run verify`, and on a release pull request,
from a `release/` branch, `node release/release-pr.ts --check`, which fails
it while its versions and changelog entries are not what `main` now plans,
while a part has changed on `main` since it was opened, or while it changes
any file but a changelog or a manifest's version;
`SonarCloud scan` analyses the
code with that run's coverage and installs nothing, then the strict gate
(`checks/sonar-gate.ts`) fails it on anything SonarCloud holds for the pull
request, or for the pushed branch at the commit. On a pull request,
`.github/workflows/pull-request-text.yml`, run again when the pull request is
edited, calls the shared `shared-pull-request-text.yml` for two more: `Commit messages` (`checks/commit-subject.ts`) refuses
a commit subject or title that names the review instead of the change, and
`Issue checkboxes` (`checks/issue-boxes.ts`, with a read-only token, installing
only the Markdown parser it runs on) fails
while a box on an issue the pull request closes is neither ticked nor
explained; an edit to the issue does not run it again. SonarCloud project
`koodauspaja_workbench`: the built-in Sonar way gate, new code the last 30
days, every language on Sonar way comprehensive, Automatic Analysis off
(setup 007).

## Renovate

The Renovate app is on the organisation for selected repositories; this one
is added to them once `renovate.json` is on `main` (setup 008, Step 2).
`renovate.json` extends the shared preset
`presets/renovate-base.json`: Monday before 07:00 Helsinki, 10 open and 2 an
hour, label `dependencies`, releases 14 days old, lockfile maintenance, no
automerge; GitHub Actions updates and a Node major wait for approval in the
Dependency Dashboard issue, labelled `chore` and typed Task. `@types/node` is
held to `.nvmrc`'s Node line (setup 008). The preset also proposes a newer
`workbench--v…` tag for a project's plugin pin, and workbench's own releases
without the 14-day wait (setup 009).

## Releases

A release is the pull request `npm run release:pr` opens from `release/main`,
with each changed part's version and changelog entry; it has no issue and no
card, and running the command again rebuilds it, over changes made on it by
hand only with `--force`.
`.github/workflows/release.yml`, on every push to `main`, runs the release
tool from source (`node release/release.ts`): each part listed in
`release-parts.json` whose manifest names a version not yet released is
published, tagged `<name>--v<version>` with an annotated tag naming
`github-actions[bot]`, and given a GitHub release from its
`CHANGELOG.md`. npm organisation `koodauspaja`, free public plan;
`@koodauspaja/presets`, `@koodauspaja/checks` and `@koodauspaja/release` are
published by trusted publishing from that workflow, with publishing by token
disallowed. The checks and the release tool are built to JavaScript first, in
a job of the workflow that can write nothing. The plugin `workbench`, in the
marketplace `koodauspaja`, is released by tag only, from the manifests in
`.claude-plugin/`, with the whole repository as its folder (setup 010). The
shared CI, `ci`, is released by tag only too, from `ci/ci.json`, its versions
covering the two shared workflows (setup 007).

## Sourcery

On the organisation's **Team** plan: at most 10,000 changed lines per pull
request, and 40,000 lines per seat per month, pooled. It has reviewed pull requests here since #12; it stayed silent on #8 and #10, unexplained, and `@sourcery-ai review` starts a review that does not come by itself (#14).
The repository is meant to have settings of its own, not the organisation's,
though the dashboard has been seen to switch it back to the organisation's;
it applies the organisation's rules, its rules 1 (secrets), 2 (English) and 3
(what a comment is), which every `koodauspaja` repository shares, beside its
own five: privacy, a comment's record paths, tests, nothing hard-coding one
project, and how it is run. All of them are the text in
`docs/setup/004-sourcery-setup.md`, explained in `REVIEW_RULES.md`. Base branch `^main$`; `package-lock.json` is filtered out. Sourcery may not
approve pull requests.

## Labels

| Label | For |
|---|---|
| `enhancement`, `chore`, `bug` | The kind of work, paired with the Issue Types Feature, Task and Bug |
| `plugin`, `checks`, `presets` | The part an issue touches, when it touches one |

## Board

Organisation project `Workbench`, number 4, public:
<https://github.com/orgs/koodauspaja/projects/4>. Linked to this repository.

| Column | Moved into by |
|---|---|
| `Backlog` | GitHub, when an issue is opened (**Auto-add to project**, then **Item added to project**) |
| `Ready` | A human, or Claude quoting the human who said to start |
| `In Progress` | Claude, when it starts |
| `In Review` | GitHub, when a pull request names the issue (**Pull request linked to issue**) |
| `Done` | GitHub, when the issue closes or its pull request merges (**Item closed**, **Pull request merged**) |

**Auto-close issue** and **Auto-add sub-issues to project** are on, as on a new
project. The one view is `Board`, in the board layout.
