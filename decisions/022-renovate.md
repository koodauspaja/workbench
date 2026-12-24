# 022 — Renovate: a shared preset from day one

Setup 008, issue #22. Miikka chose the first two decisions on 2026-12-24; the
rest take the stricter of footy-trends' setup 010 and `renovate.json` and
treenivihko's setup 008, `renovate.json`, `decisions/020-renovate.md` and
`decisions/092-renovate-fix-on-its-branch.md`.

## Decisions

| Decision | Why |
|---|---|
| The settings are a shared preset, `presets/renovate-base.json`, which `renovate.json` extends | Miikka: "preset from day one". The same choice as the Biome and TypeScript presets (`decisions/011-project-init.md`): running on it here tests it, and the apps and the new-project wizard extend it, pinned to a release, once the distribution step says how. Renovate reads a preset from the default branch, so a change to it takes effect here once merged |
| `CLAUDE.md`'s shared rules name Renovate's pull requests as the one change with no issue, and put a fix one needs on its own branch, a human asking for it agreeing and starting it | Miikka: "yes, add both exceptions". Treenivihko's `CLAUDE.md` and its records 020 and 092; footy-trends has neither written down. An issue per weekly update would only repeat the pull request |
| A release is proposed only once it is 14 days old, and one with no timestamp is held | Treenivihko's; footy-trends has no age limit. Renovate's pull requests come from branches of this repository, so their CI runs hold `SONAR_TOKEN`, and a compromised release is usually found and pulled within days |
| Every GitHub Actions update waits for approval in the Dependency Dashboard | Treenivihko's; footy-trends proposes them like any update. A job runs its actions on the runner that holds its secrets, and the age limit does not stop a compromise found late |
| A Node major in `.nvmrc` waits for approval, and only even-numbered lines are proposed | Treenivihko's. The odd lines are never long-term supported, and `engines` and the `@types/node` hold move with a major, by hand |
| `@types/node` is held below the Node line after the one `.nvmrc` names, in workbench's own `renovate.json` | Treenivihko's hold. It is this repository's, not the preset's, since each project's Node line is its own; the test reads it against `.nvmrc` |
| Monday before 07:00, Helsinki; 10 open; label `dependencies`; lockfile maintenance; no automerge | Both apps. The hourly limit is footy-trends' 2, the lower of the two. Automerge is Renovate's default, off, so the preset does not repeat it: a preset holds only settings that change something |
| No custom manager for the npm version | CI reads it from `packageManager` (`decisions/016-ci-and-sonarcloud.md`), a field Renovate's npm manager reads. Both apps write the version into other files and keep a manager and a test for each |
| No assignee | Footy-trends assigns its owner; the board shows the work, and two people share it here |
| The Dependency Dashboard is labelled `chore`, and typed Task by hand once | Treenivihko's. Renovate cannot set an Issue Type |
| The preset and the configuration are checked by Renovate's validator by hand, with `--strict` and, for the preset, `--no-global` | Treenivihko validates by hand too. Running it in CI would install Renovate on every run for a file that changes rarely; the unit test holds what the files promise |
