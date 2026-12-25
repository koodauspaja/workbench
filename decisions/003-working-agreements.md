# 003 — Working agreements and templates

Setup 003, issue #3. Workbench's `CLAUDE.md`, its issue and pull request
templates, and `docs/infrastructure.md`. Miikka chose the first three
decisions below on 2026-12-23, one question at a time.

## Decisions

| Decision | Why |
|---|---|
| No skills in this step; `CLAUDE.md` states the workflow, followed by hand | The skills are what workbench exists to share. Writing them now, before the plugin that carries them, would mean writing them twice. The plugin's first piece of work builds them, and workbench then uses its own plugin as every project will |
| No spec files: a feature's issue is its specification, and must state its **size** and how it differs from any existing version | A spec pays off for screens and user flows; for a check or a skill it would mostly repeat the issue. The two required sections answer the two ways shared work goes wrong: a rule whose size is never agreed grows to many times what it needed, a small commit-subject rule into well over a thousand lines; and a copy of one existing version carries that version's blind spots |
| Workbench keeps its own `decisions/` | The reason for a shared rule sits beside the rule. A project that takes up the shared version names workbench's record in a new record of its own. How a project's code cites a workbench record is settled when the comment check moves here |
| Every piece of work carries its issue's number; features have no sequence of their own | A separate feature sequence earns its place only where a spec's number must lead to its record. With no specs, the issue number already leads from any file to the others |
| Where existing versions of a rule differ, the stricter is kept | Below. Miikka asked for it on reading the first plan, which drew on one existing version alone and had skipped what another enforced: a rule relaxed once is hard to tighten again |
| A top-level declaration's doc comment cites a record of its own, whatever the file's header cites | A reader who lands on one function reads its doc comment, not the file's header; the citation has to be where the reader is. It is also the reading a mechanical comment check can hold, and workbench will host that check |
| `docs/infrastructure.md` from the start, updated in the pull request that changes a setting | Setup documents say how to build the infrastructure, not how it is set now; a record of the running system that is updated in the same pull request as the change cannot fall behind it |
| Rules about tools workbench does not have yet are left out | The verify script, coverage gaps, end-to-end tests, Renovate and Sourcery each arrive with a setup step, which adds its rule |
| Rules that belong to one project's domain are left out | User-facing language, database migrations, a particular user's privacy, offline use and a particular external API are a project's own, and a shared rule about them would be wrong for the next project |

## The rules, and why each is kept

| Rule | Why |
|---|---|
| Three human gates; card through `Ready`; quote the instruction | Agreeing, starting and merging are a person's decisions; a quoted instruction shows which one was given |
| Never start without asking whether the issue is good | Work started on an unagreed issue is work that may be thrown away |
| Examples of what is not a start | The cases that are mistaken for a start are concrete, and naming them prevents them |
| Scope boxes ticked as well as Acceptance criteria | Scope says what was built, criteria what it achieves; each can be missed without the other |
| Boxes ticked before the pull request opens | Nothing fails when they are skipped, so the moment is fixed |
| Commit subjects say what changed | `main`'s log is read without the pull request beside it |
| A record takes a reason cut from a comment | A reason removed from code is kept where the next reader looks for it |
| No placeholder records | An empty record says a decision was made when none was |
| No test name cites an issue; no stacked doc comments | An issue number says nothing once closed, and two doc comments on one thing contradict each other in time |
| Search for the old behaviour's words | A stale sentence is a contract someone will follow |
| A file no test imports counts as uncovered | A coverage summary can leave such a file out and still show 100% |
| Review before the first push, and on every change since | A change pushed after the first review is reviewed as carefully as the first |
| A chore that needs design decisions becomes a feature | A design decision needs the agreement a feature gets |
| Blank issues off | Every issue starts from a template that asks the right questions |
| No `[BUG]`-style title prefixes | The label and Issue Type already say the kind |
| No email addresses or users' personal details on GitHub | The repositories are public and their history is copied into every clone; a maintainer is still named in a record of what they decided |
