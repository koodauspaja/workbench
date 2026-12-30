# Project instructions

## What this is

The shared tools of koodauspaja's projects: Claude Code skills and hooks in
`plugin/`, check scripts in `checks/`, and presets in `presets/`. Projects take
them as released versions instead of keeping copies, which drift apart. A
change here changes how every project that takes it works.

Two things hold for every piece of work:

- **Read any existing version first.** Before writing anything a project
  already has, read every version that exists: the organisation's other
  repositories keep their rules in `CLAUDE.md` and their skills beside it. They are references, not
  templates: list what each does that another lacks, keep the stricter rule
  where they differ, and build the union or something better. The issue says
  how the result differs from them, describing each by what it does: workbench
  is public, and names no other project anywhere, so that whoever takes it up
  needs to know nothing about where it came from.
- **Agree the size before building.** A check, hook or skill starts as the
  smallest thing that does its job, and its issue says how big that is ("a
  hook, about 10 lines" is not "a hook, a CI job and a required check"). When
  review keeps growing it past that, stop and ask.

## Rules every project shares

They are released with `@koodauspaja/presets`, which a project pulls into its
`CLAUDE.md` with `@node_modules/@koodauspaja/presets/shared-rules.md`; here
they come from the source:

@presets/shared-rules.md

## Workflow

One path for features, chores and bugs. The differences:

| | Feature | Chore | Bug |
|---|---|---|---|
| Is | A new skill, check or preset, or a new behaviour in one | Setup, tooling, dependencies, documentation | Something that does not do what it says |
| The issue also states | Its size, and how it differs from any existing version | Its scope | How to reproduce it |
| Decision record | always | when it changes something meaningful | when it changes something meaningful |
| Branch | `feature/42-short-name` | `chore/42-short-name` | `bug/42-short-name` |

1. **Open the issue** from its template, with its label and Issue Type. It
   lands on the board in `Backlog` by itself.
2. **Agree the work.** Open questions are asked one at a time, in a sentence or
   two, in terms of what happens rather than how the code does it. A human says
   **go** on the issue. The issue is what is approved, not the chat and not
   files on Claude's machine, so whatever the discussion decided is in it.
3. **Authorise the start.** Until a human has, there is no branch, no code and
   no board change. The card passes through `Ready` either way, then
   `In Progress`, then the branch exists. If the human authorised the start
   without moving the card, Claude moves it to `Ready` first, quoting them.
4. **Implement** within the issue: tests, the decision record, and nothing
   unrelated.
5. **Open the pull request** from its template: the author's review done, the
   issue's boxes ticked. Opening it moves the card to `In Review`.
6. **A human merges**, or tells Claude to. However green it is.

A fix that a Renovate pull request needs in order to pass skips steps 1 to 3,
and gets no card. Once a human has asked for it, Claude makes it as in step 4,
with the update as its scope in place of an issue: only what the update needs,
and anything more is a chore with its own issue. It is pushed to Renovate's
branch after the author's review, as in step 5, and a human merges, as in
step 6.

A chore or a bug that turns out to need design decisions stops and becomes a
feature.

## Numbering

Every piece of work carries its issue's number, so any one of its files leads
to the others. There are no spec files: the issue is the specification.

| Work | Issue title | Decision record | Branch |
|---|---|---|---|
| A feature, issue 42 | a plain sentence saying what it adds | `decisions/042-…` | `feature/42-…` |
| A chore or a bug, issue 42 | a plain imperative sentence | `decisions/042-…` | `chore/42-…`, `bug/42-…` |
| A setup step | `Setup 004: <what>` | `decisions/` with its issue's number | `chore/<issue>-…` |
| A fix on Renovate's pull request 88 | — | `decisions/088-…`, when it decides something | Renovate's own |

## Reference

- What exists now, and its settings: `docs/infrastructure.md`. **A change to
  the repository's or the board's settings updates it in the same pull
  request**, and a fact in it that the live system contradicts is a bug to fix
  on sight.
- Standing the infrastructure up from zero: `docs/setup/`, in the order its
  README gives. It is a procedure, not a description of the running system.
- Decision records: `decisions/`.
- What Sourcery checks, and why: `REVIEW_RULES.md`. A change to a rule
  changes `docs/setup/004-sourcery-setup.md` and `REVIEW_RULES.md` in one pull
  request, and the dashboard by hand once it merges.
- The board: <https://github.com/orgs/koodauspaja/projects/4>.
- **`npm run verify` before every push**: lint, types, unit tests at 100%
  coverage, and a shuffled run, stopping at the first failure
  (`docs/setup/006-project-init.md`).
- **Workbench's own settings are the shared presets.** The root `biome.json`
  and `tsconfig.json` only extend `presets/`; a setting changes in the preset.
- **CI** runs `npm run verify` and SonarCloud's scan on every pull request to
  `main`, checks its commit subjects and title against the rule above, and
  checks the boxes on the issues it closes; a merge needs all four and
  `Sourcery review`
  (`docs/setup/007-ci-and-sonarcloud.md`).
- **The plugin** `workbench` carries the skills every project shares:
  `start-work`, `open-issue`, `self-review`, `open-pr` and `new-project`, and the commands
  in `plugin/` they run (`docs/setup/010-plugin.md`). Until workbench
  pins a release of its own plugin, here they are read and followed by hand.
- **A release** is the pull request `npm run release:pr` opens from `main`:
  each changed part's version, computed from its commits, and its changelog
  entry. Merging it publishes each part, tags it `<name>--v<version>` and
  writes its GitHub release (`docs/setup/009-releases.md`).
- **A green check is not a review.** Until a script reads Sourcery's verdict,
  the review's body is (`docs/setup/004-sourcery-setup.md`, *What is easy to
  misread*).
- **SonarCloud holds nothing.** CI's strict gate fails on any issue, hotspot
  or duplicated line, waived in SonarCloud's interface or not; a finding wrong
  for the code is ignored in `sonar-project.properties`, with its reason.
