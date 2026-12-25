# 022 — Renovate: a shared preset from day one

Setup 008, issue #22. Miikka chose the first two decisions on 2026-12-24; the
rest keep dependency updates safe for a repository whose CI holds secrets,
and quiet enough to be read.

## Decisions

| Decision | Why |
|---|---|
| The settings are a shared preset, `presets/renovate-base.json`, which `renovate.json` extends | Miikka: "preset from day one". The same choice as the Biome and TypeScript presets (`decisions/011-project-init.md`): running on it here tests it, and other projects and the new-project wizard extend it, pinned to a release, once the distribution step says how. Renovate reads a preset from the default branch, so a change to it takes effect here once merged |
| `CLAUDE.md`'s shared rules name Renovate's pull requests as the one change with no issue, and put a fix one needs on its own branch, a human asking for it agreeing and starting it | Miikka: "yes, add both exceptions". An issue per weekly update would only repeat the pull request, and a fix an update needs belongs with that update, where its checks run |
| A release is proposed only once it is 14 days old, and one with no timestamp is held | Renovate's pull requests come from branches of this repository, so their CI runs hold `SONAR_TOKEN`, and a compromised release is usually found and pulled within days |
| Every GitHub Actions update waits for approval in the Dependency Dashboard | A job runs its actions on the runner that holds its secrets, and the age limit does not stop a compromise found late |
| A Node major in `.nvmrc` waits for approval, and only even-numbered lines are proposed | The odd lines are never long-term supported, and `engines` and the `@types/node` hold move with a major, by hand |
| `@types/node` is held below the Node line after the one `.nvmrc` names, in workbench's own `renovate.json` | Types for a newer Node would let code use what the runtime lacks. The hold is this repository's, not the preset's, since each project's Node line is its own; the test reads it against `.nvmrc` |
| Monday before 07:00, Helsinki; 10 open; 2 an hour; label `dependencies`; lockfile maintenance; no automerge | Updates arrive once a week, in a batch small enough to read, before the working day. Automerge is Renovate's default, off, so the preset does not repeat it: a preset holds only settings that change something |
| No custom manager for the npm version | CI reads it from `packageManager` (`decisions/016-ci-and-sonarcloud.md`), a field Renovate's npm manager reads. Writing the version into other files would need a manager and a test for each |
| No assignee | The board shows the work, and two people share it here |
| The Dependency Dashboard is labelled `chore`, and typed Task by hand once | Every issue carries its kind label and Issue Type (`CLAUDE.md`), and Renovate cannot set an Issue Type |
| The preset and the configuration are checked by Renovate's validator by hand, with `--strict` and, for the preset, `--no-global` | Running it in CI would install Renovate on every run for a file that changes rarely; the unit test holds what the files promise |
