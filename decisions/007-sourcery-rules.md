# 007 — Sourcery: settings of its own, and the stricter of both apps' rules

Setup 004, issue #7. How Sourcery reviews workbench's pull requests. Read
alongside `REVIEW_RULES.md`, which explains each block.

## Decisions

| Decision | Why |
|---|---|
| The organisation's Team plan; the limits are read from Sourcery's plans page, not from either app | Miikka, 2026-12-23: the plan is the whole organisation's, and it is Team. Both apps' docs give limits in diff characters over a rolling seven days: footy-trends' names the Pro plan, treenivihko's the Team plan with numbers that do not match it; Sourcery's page on 2026-12-23 gives changed lines per pull request and lines per developer per month, and says Pro is no longer sold. Both apps' docs are to be fixed, each with an issue of its own |
| Repository settings of its own, and the organisation's rules not applied | The organisation's settings and rules are footy-trends', about Finnish UI text, specs and data providers this repository does not have. Treenivihko has settings of its own for the same reason. The dashboard's **Also apply organization rules** could add organisation rules to the repository's; it is off because those rules are one app's. If the shared blocks ever move to the organisation, this is the switch that brings them in |
| Where the apps' rules differ, the stricter is kept | As in `decisions/003-working-agreements.md`. The table below has each rule |
| A new block: nothing in `plugin/`, `checks/` or `presets/` hard-codes one project | The drift workbench exists to end starts when a shared script names one app's paths or terms |
| The context block says two people have write access, and that a fork's pull request is possible | Miikka, 2026-12-23: Kalle may open pull requests here too. Treenivihko's context block says one writer, which would be false here. The repository is public, so anyone can open a pull request from a fork (setup 001); its workflows wait for approval, and its risks are still reported |
| No rule that a skill's text and its check change together | A rule sees only changed lines, so it cannot see the half that did not change. A script does it later |
| Plain `**`, as both apps use, with its reach to dot-names written down as unmeasured | Miikka, 2026-12-23. The review of this pull request added longer patterns round after round, each for a case nobody had seen; it was stopped and asked, as `CLAUDE.md` says to. Secret scanning and push protection check every file whatever its name |
| **Let Sourcery approve pull requests** is off | Miikka, 2026-12-23. Once branch protection requires an approving review, Sourcery's approval, including its two-line quick check after a push, could pass for that review, and merging is a person's. Its comments still arrive; its verdict is read from the review's body, as `CLAUDE.md` says |
| The comment block covers code files and `plugin/hooks/**` only, for now | Markdown is prose, and YAML here so far is configuration. Setup 007's workflows widen it |

## Where each rule came from

| Rule | footy-trends | treenivihko | Workbench |
|---|---|---|---|
| No secrets | Block 4, `**` | Block 1, `**` | Block 1 |
| No personal data | No | Block 1: a real person's data, a child user | Block 1: no email address, nothing about a project's users |
| English in every changed file | Block 6, `**` | Convention only | Block 2 |
| Comments say what code is for, and cite records | Block 7, code paths | Convention only | Block 3, to `CLAUDE.md`'s stricter wording |
| New behaviour has a test | Block 3 | Convention, and coverage | Block 4 |
| Nothing hard-codes one project | — | — | Block 5, new |
| Context: how the repository is run | No | Block 4 | Block 6, two writers, no database or users |
| Finnish UI, spec-to-record drift, caching, AI output | Blocks 1, 2, 5 | Blocks 2, 3 | Left out: one app's own, or no specs here |
| What is easy to misread | Every pitfall, with dated evidence | A shorter list | Every pitfall from both, including footy-trends' "read the check at the commit" |
