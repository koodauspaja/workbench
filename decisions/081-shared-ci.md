# 081 — Projects call workbench's CI, released with its own version

Issue #81. While agreeing the new-project wizard's files (#74), Miikka chose
that a new project calls workbench's CI rather than copying it: "call
workbench's workflow", then "own issues" for this piece. Agreeing #81: "both"
kinds of checks, "its own version", then "size agreed, go ahead with #81".

## Decisions

| Decision | Why |
|---|---|
| Two shared workflows, `shared-ci.yml` (lint, types, unit tests, SonarCloud) and `shared-pull-request-text.yml` (commit messages, issue boxes), each called with `workflow_call` | A calling project's required checks are then workbench's four and Sourcery's, and the shared rules' issue-boxes rule holds there. Two, as workbench had, since the text checks run again when a pull request is edited and the others need not |
| Workbench's `ci.yml` and `pull-request-text.yml` call them at the same commit, with the check commands from source | Workbench tries every change to its CI, and to its checks, before any project takes them |
| A project runs the checks from its own `@koodauspaja/checks`, installed with `npm ci --ignore-scripts` and run with `npx --no-install`; the caller's `checks` input says which | Renovate moves the checks with the project's other dependencies. The lockfile's integrity is checked, no package's install script runs beside the token, and nothing is fetched by a version a pull request could name |
| The scan is told SonarCloud's address on the command line | A pull request that pointed `sonar.host.url` elsewhere in `sonar-project.properties` would otherwise send `SONAR_TOKEN` there |
| The release check on a `release/` branch runs where the project has `release-parts.json`, from its installed `@koodauspaja/release` | Only a project that releases with the tool has a release pull request to check |
| The CI is a release part, `ci`, its manifest `ci/ci.json` with its changelog and README in `ci/`, its paths the two workflows; tags `ci--v<version>`, no npm | A change to CI reaches projects as its own version, with its own changelog, and not when the plugin happens to release. The release tool already releases a part by tag alone |
| A project pins the shared workflows to the commit a release tag names, with the tag as a comment beside it; the Renovate preset reads `ci--v` tags as versions and proposes each new one without the approval other GitHub Actions wait for, or the 14 days, matching the workflow's full path too | Every action here is pinned to a commit. The approval is for releases nobody here has read; each CI release was reviewed and merged in workbench, as the presets' are |
| The required checks are renamed `CI / …` and `Pull request text / …`, and `main`'s ruleset changes with the merge | GitHub names a shared workflow's job after the job that calls it too. A required check under its old name would never report again and block every merge |
