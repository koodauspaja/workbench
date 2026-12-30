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

These are written so they can move into the plugin unchanged, once it exists.

- **Three points belong to a human, whatever the work type:** agreeing the
  work, authorising the start, and merging. Everything Claude does sits
  between them, never across one.
  - **Agreeing** is a human saying **go** on the issue, once every open
    question is answered.
  - **Starting** is a human moving the card to `Ready`, or telling Claude to
    start, in any words. One message can do both: "sounds good, go ahead" is a
    go and a start. **Never start without having asked whether the issue is
    good and been answered**; a card a human put in `Ready` is that answer.
  - **A fix on a Renovate pull request** has no issue to say go on: a human
    asking Claude to fix that pull request agrees the work and starts it.
  - **Engagement is not agreement.** None of these is a go or a start, and
    Claude has treated each as one: "#119 next, right? you got all you need?"
    (a question about order); "if you see value splitting this, it's ok too"
    (permission to reshape the work, not to begin it); silence; Claude's own
    summary saying the checklist is confirmed.
- **Claude never moves a card to `Ready`, and never merges, on its own
  initiative.** When a human has said to, Claude does it and quotes the
  sentence it is acting on, in the same message. The quote is evidence, not a
  password: it has to read plainly as an instruction.
- **Every change goes through an issue, a branch and a pull request.** Nothing
  is committed to `main` directly, documentation included. The exceptions are
  Renovate's dependency pull requests and the release pull request
  `koodauspaja-release-pr` opens, which have no issue: a release holds only
  what came through its own. They pass the same checks, get no card, and a
  human merges them. A fix that a Renovate pull request needs in order to pass
  is a commit on that pull request's own branch, with no issue either.
- **Every issue has its kind label and the Issue Type that pairs with it**:
  `enhancement` → Feature, `chore` → Task, `bug` → Bug. `gh issue create`
  cannot set the type, so it is set right after:
  `gh api repos/{owner}/{repo}/issues/N -X PATCH -f type=Task`.
- **An issue's box is ticked when its outcome is verified**, not when the code
  is written: Acceptance criteria always, and Scope where the issue has one. If
  a criterion says something happens, make it happen and look. A box that
  cannot be ticked honestly says so on the box:
  `- [ ] The criterion — **not ticked: why**`. Boxes are ticked before the
  pull request opens: the `Issue checkboxes` check fails on a bare one, and an
  edit to the issue does not run it again, so a late tick needs a re-run.
- **A pull request links its issue with a closing keyword**: `Closes #N`, never
  a bare `#N`; Renovate's and release pull requests have no issue to link. GitHub also
  reads the keyword in a squash commit body, so a merge that must not close the
  issue does not contain the phrase in any form.
- **A commit's subject says what the commit changes**, in words a reader of
  `main`'s log understands without opening the pull request; never which
  review round, finding or reviewer it answers, which goes in a pull request
  comment. Good: `feat: check that an applied migration is never edited`. Bad:
  `fix: answer the second Sourcery round`. A pull request is usually merged by
  squash, which makes its title the commit's subject, so the title follows the
  same rule.
- **No email address and no one's personal details go on GitHub.** The
  repositories are public, and files and history are copied into every clone:
  no real email address in files, issues, pull requests, comments or commit
  messages, and nothing about a project's users. Examples use `example.com`,
  and commits use the GitHub noreply address. A maintainer who decided
  something is named in its decision record.
- **Decision records are added, never edited.** A later record names the one
  it overrides, and the earlier one stays as it was. The one addition a record
  takes is a reason cut from a comment: it goes to the record of the change
  that last wrote that comment, found with `git blame`, under a dated heading
  naming the file and the commit it was cut at. A change with nothing to
  explain writes no record, and nothing creates a placeholder one.
- **A comment says what a thing is for**, in one to three lines, or names a
  constraint the code cannot show. Then come the paths of the decision records
  behind it, the oldest first. The paths go on the file's header comment and on
  each top-level declaration's doc comment, which cites a record of its own
  whatever the header cites; a field's comment, a method's and a comment
  inside a function are covered by the declaration they sit in. One doc
  comment is never stacked on another. History (how it used to work, which
  pull request found it, what a reviewer said) goes in the record. No comment
  and no test name cites an issue or a pull request.
- **Before changing code, read why it is the way it is**: the decision records
  its comments name, then `decisions/` searched for its file and function
  names, then its history (`git log -L`, `git log -S`).
- **When behaviour changes, search for the old behaviour's words**, not only
  its code: the value, the name, the mechanism, across `decisions/`, `docs/`,
  comments and tests. A stale sentence is a contract someone will follow.
- **Unit coverage is 100%, and the thresholds are never lowered.** An uncovered
  line gets a test, or its file an exclusion with its reason. A file that no
  test imports counts as uncovered, even when the coverage summary leaves it
  out.
- **The author reviews before anyone else does.** Before the first push, and
  on every change pushed after it, the diff gets the `code-review` skill, with
  what it finds fixed. The aim is no review findings at all, rather than
  findings answered afterwards.
- **English everywhere**: code, comments, issues, commits, decision records
  and documents.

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
