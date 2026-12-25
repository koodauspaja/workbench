# 007 — Sourcery: settings of its own, and the stricter rule kept

Setup 004, issue #7. How Sourcery reviews workbench's pull requests. Read
alongside `REVIEW_RULES.md`, which explains each block.

## Decisions

| Decision | Why |
|---|---|
| The organisation's Team plan; the limits are read from Sourcery's plans page, not from earlier write-ups | Miikka, 2026-12-23: the plan is the whole organisation's, and it is Team. Earlier write-ups gave limits in diff characters over a rolling seven days, one naming a plan no longer sold and one giving numbers that did not match its plan; Sourcery's page on 2026-12-23 gives changed lines per pull request and lines per developer per month. A vendor's limits are read at the source |
| Repository settings of its own, and the organisation's rules not applied | The organisation's settings and rules held one project's rules, about user-facing language, specs and data providers this repository does not have. The dashboard's **Also apply organization rules** could add organisation rules to the repository's; it is off while they are one project's. If the shared blocks ever move to the organisation, this is the switch that brings them in |
| Where existing versions of a rule differ, the stricter is kept | As in `decisions/003-working-agreements.md`. The table below has each rule |
| A new block: nothing in `plugin/`, `checks/` or `presets/` hard-codes one project | The drift workbench exists to end starts when a shared script names one project's paths or terms |
| The context block says two people have write access, and that a fork's pull request is possible | Miikka, 2026-12-23: Kalle may open pull requests here too. A context block that said one writer would be false here, and would make the reviewer wave away risks that exist. The repository is public, so anyone can open a pull request from a fork (setup 001); its workflows wait for approval, and its risks are still reported |
| No rule that a skill's text and its check change together | A rule sees only changed lines, so it cannot see the half that did not change. A script does it later |
| Plain `**`, with its reach to dot-names written down as unmeasured | Miikka, 2026-12-23. The review of this pull request added longer patterns round after round, each for a case nobody had seen; it was stopped and asked, as `CLAUDE.md` says to. Secret scanning and push protection check every file whatever its name |
| **Let Sourcery approve pull requests** is off | Miikka, 2026-12-23. Once branch protection requires an approving review, Sourcery's approval, including its two-line quick check after a push, could pass for that review, and merging is a person's. Its comments still arrive; its verdict is read from the review's body, as `CLAUDE.md` says |
| The comment block covers code files and `plugin/hooks/**` only, for now | Markdown is prose, and YAML here so far is configuration. Setup 007's workflows widen it |

## The rules, and why each is kept

| Rule | Here | Why |
|---|---|---|
| No secrets | Block 1 | A leaked secret cannot be taken back from a public history |
| No personal data | Block 1: no email address, nothing about a project's users | What counts depends on what a repository holds; a repository of tools holds addresses and users' details nowhere |
| English in every changed file | Block 2 | One language keeps code and documents readable to everyone who works on them; a convention alone lets it slip in a comment or a heading |
| Comments say what code is for, and cite records | Block 3, to `CLAUDE.md`'s wording | A comment that narrates history stops being true; a record cited where the reader is leads to the reason |
| New behaviour has a test | Block 4 | Coverage counts lines run, not cases checked |
| Nothing hard-codes one project | Block 5 | Shared parts must suit every project that takes them |
| Context: how the repository is run | Block 6, two writers, no database or users | Without it a reviewer assumes a typical service and raises risks the repository does not have |
| User-facing language, spec-to-record drift, caching, AI output | Left out | Each is a project's own domain, or needs specs this repository does not keep |
| What is easy to misread | Every pitfall, with dated evidence, including "read the check at the commit" | A pitfall written down with when it was seen is checkable; one remembered is not |
