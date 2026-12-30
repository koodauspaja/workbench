# 003 — Templates and working agreements

## Goal

Confirm that issues and pull requests start from their templates, and that
Claude Code finds its instructions. Nothing is created here: all of it arrives
with the clone.

| What | Where |
|---|---|
| The rules and the workflow | `CLAUDE.md`, which pulls in the rules every project shares from `presets/shared-rules.md` |
| The issue templates: feature, chore and bug | `.github/ISSUE_TEMPLATE/` |
| The pull request template | `.github/PULL_REQUEST_TEMPLATE.md` |
| How the repository and board are set now | `docs/infrastructure.md` |
| Why things are the way they are | `decisions/` |

There are no skills yet. They are the plugin's first piece of work, and this
repository then uses its own plugin, as the projects it serves do; until then
`CLAUDE.md` states the workflow and it is followed by hand
(`decisions/003-working-agreements.md`).

---

## Step 1 — The issue templates

Repository → **Issues** → **New issue**. It offers Feature, Chore and Bug.
`config.yml` turns blank issues off, so an issue from anyone with Read or
Triage access starts with a kind. Anyone with Write access or above, which in
`koodauspaja` is every member, still sees a **Blank issue** option marked
"Maintainers only": GitHub keeps it for them, and no setting removes it. A
maintainer picks a template instead.

Each template sets its label and Issue Type, which pair as `enhancement` →
Feature, `chore` → Task and `bug` → Bug. An issue made with `gh issue create`
skips the template, so its type is set afterwards; `CLAUDE.md` has the
command.

The Feature template asks for the feature's **size** and its **differences**
from each project's own copy. There are no spec files: the issue is the
specification.

## Step 2 — The pull request template

Open a pull request from any branch. Its description starts with `Closes #`.

## Step 3 — Claude Code reads the rules

Start Claude Code at the repository root and run `/memory`. The list includes
the project's `CLAUDE.md` and `presets/shared-rules.md`, which it pulls in
from the repository itself, so nothing needs installing first. Another project
pulls the same rules in from `@koodauspaja/presets`, once installed, as its
README says.

## Step 4 — Describe what exists

`docs/infrastructure.md` describes the repository, its labels and the board as
they are set now. If your organisation, project number or settings differ from
this one's, change it to match; from here on, a pull request that changes a
setting changes this file too.

---

## Done when

- [ ] **New issue** offers the three templates, and each sets its label and
      Issue Type
- [ ] `config.yml` on `main` has `blank_issues_enabled: false`; the only blank
      issue offered is the one marked "Maintainers only"
- [ ] A new pull request opens with the template
- [ ] `/memory` in Claude Code lists the project's `CLAUDE.md` and the shared
      rules it pulls in
- [ ] `docs/infrastructure.md` matches your repository and board

## Next

→ [004 — Sourcery](004-sourcery-setup.md)
