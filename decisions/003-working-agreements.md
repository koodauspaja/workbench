# 003 — Working agreements and templates, from both apps

Setup 003, issue #3. Workbench's `CLAUDE.md`, its issue and pull request
templates, and `docs/infrastructure.md`. Miikka chose the first three
decisions below on 2026-12-23, one question at a time.

## Decisions

| Decision | Why |
|---|---|
| No skills in this step; `CLAUDE.md` states the workflow, followed by hand | The skills are what workbench exists to share. Copying the apps' skills in now would be the line-for-line port this repository is meant to replace, and would be rewritten when the plugin lands. The plugin's first piece of work builds them, and workbench then uses its own plugin as the apps will |
| No spec files: a feature's issue is its specification, and must state its **size** and its **differences** from each app's copy | A spec pays off for screens and user flows; for a check or a skill it would mostly repeat the issue. The two required sections answer the two ways shared work has gone wrong: footy-trends #841 grew from a commit-subject rule to 1 316 lines because its size was never agreed, and a port of one app's copy carries that app's blind spots |
| Workbench keeps its own `decisions/` | The reason for a shared rule sits beside the rule. An app that switches to the shared version names workbench's record in a new record of its own. How an app's code cites a workbench record, which footy-trends' comment check does not yet allow, is settled when that check moves here |
| Every piece of work carries its issue's number; features have no sequence of their own | Treenivihko numbers features apart from issues because each has a spec whose number must lead to its record (its `decisions/042-feature-numbering.md`). With no specs, the issue number already does that |
| Where the two apps' rules differ, the stricter is kept | Below. Miikka, on reading the first plan, which drew on treenivihko alone: "footy-trends is more strict. or has some things skipped in treenivihko" |
| A top-level declaration's doc comment cites a record of its own, whatever the file's header cites | Footy-trends' reading (its `decisions/839-mechanical-comment-rules.md`, which Miikka chose on 2026-11-21), and the one its comment check enforces. Treenivihko lets the header cover the file. Workbench will host the check, so its own rule is the one the check holds |
| `docs/infrastructure.md` from the start, updated in the pull request that changes a setting | Both apps keep one; footy-trends' `CLAUDE.md` adds the same-pull-request rule. Setup documents say how to build it, not how it is set now |
| Rules about tools workbench does not have yet are left out | The verify script, coverage gaps, end-to-end tests, Renovate and Sourcery each arrive with a setup step, which adds its rule |
| Rules that are one app's own are left out | Finnish for users, migrations, a child's privacy, an offline field, the TASO API |

## Where each rule came from

| Rule | footy-trends | treenivihko | Workbench |
|---|---|---|---|
| Three human gates; card through `Ready`; quote the instruction | Yes | Yes | Kept |
| Never start without asking whether the issue is good | Yes | No | Kept |
| Examples of what is not a start | Yes | Fewer | Footy-trends' examples |
| Scope boxes ticked as well as Acceptance criteria | Yes | Acceptance only | Both |
| Boxes ticked before the pull request opens | No | Yes | Kept |
| Commit subjects say what changed | Hook, not in `CLAUDE.md` | Yes | Kept |
| A record takes a reason cut from a comment | Yes | No | Kept |
| No placeholder records | Yes | No | Kept |
| No test name cites an issue; no stacked doc comments | Yes, checked | No | Kept |
| Search for the old behaviour's words | No | Yes | Kept |
| A file no test imports counts as uncovered | Yes, checked | No | Kept, unchecked until the checks exist |
| Review before the first push, and on every change since | Yes | First push only | Footy-trends' |
| A chore that needs design decisions becomes a feature | No | Yes | Kept |
| Blank issues off | No | Yes | Kept |
| `[BUG]`-style title prefixes | Yes | No | Left out: the label and Issue Type already say the kind |
| No email addresses or users' personal details on GitHub | Rule given in chat, for email addresses | A child's privacy only | Written down for every project; a maintainer is still named in a record of what they decided |
