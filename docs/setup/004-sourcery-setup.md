# 004 — Sourcery

## Goal

Sourcery reviews every pull request into `main` that is not a draft, against
the rules the organisation's repositories share and this repository's own,
within its plan's limits: past them it skips the
review, and *What is easy to misread* says how to tell.

This project: repository `koodauspaja/workbench`, on the organisation's
Sourcery **Team** plan, with repository settings of its own.

---

## Step 1 — Install Sourcery

1. <https://sourcery.ai> → **Sign in with GitHub**
2. **Add a repository** → yours. Sourcery installs itself as a GitHub App on it,
   or adds the repository to the App the organisation already has.

## Step 2 — `.sourcery.yaml`

It arrives with the clone and enables only Sourcery's default rules. The
repository's own rules live in the dashboard, not in this file.

## Step 3 — Give the repository its own settings

<https://app.sourcery.ai> → **Code reviews** → the repository. Turn **Use
Organization Settings** off; the repository's settings then start as a copy of
the organisation's. That is a one-time copy: a later change to the
organisation's settings does not reach the repository, and turning the toggle
back on puts the organisation's settings back in place of the repository's.
After turning it on and off again, check every tab against this page.

The review rules are a layer of their own (Step 4): the copy does not include
them, so the repository's **Review rules** tab starts with none of its own, and
its rules can run alone or alongside the organisation's.

Settings of its own keep this repository's tabs as the table below says,
whatever the organisation's are; the rules are Step 4's.

| Tab | Setting | This project |
|---|---|---|
| General | Enable Sourcery on pull requests | On |
| General | Select language | English |
| General | Enable pull request summary | On |
| General | Enable review guide | On |
| General | Enable tips and commands | On |
| General | Enable AI review comments | On |
| General | Include prompts for AI agents | Off |
| General | Learn from replies to review comments | On |
| General | Review profile | Balanced |
| General | Let Sourcery approve pull requests | **Off**: merging is a person's, and an approval could pass for a review |
| General | Path Filters | `package-lock.json` |
| Auto-review | Ignore title keywords, Labels | None |
| Auto-review | Base branches | `^main$` |
| Auto-review | Review draft pull requests | Off |
| Security | All | As they come |

Click **Apply changes**, top right, when the tabs match. Then reload the page
and check that **Use Organization Settings** is still off: on this repository
it has been seen to turn itself back on, bringing the organisation's settings
back, and why is not yet known.

The path filter keeps a lockfile out of the reviewed diff, where its large
changes would spend the size limits below. A dependency change still shows in
`package.json`, which is reviewed.

## Step 4 — Add the review rules

The rules come in two layers. **The organisation's** hold what every
`koodauspaja` repository shares: no secrets, English, and comments that say
what code is for. **The repository's** hold what is its own. A repository runs
both when its **Also apply organization rules** is on. Sourcery does not
document how the two combine, so a pull request that breaks one rule of each
checks it (Step 5). Each layer numbers its rules from 1, as the dashboard
lists them. Two subjects are split between the layers: the organisation's
rule 1 keeps secrets out and the repository's rule 1 personal data, and the
organisation's rule 3 says what a comment is and is not while the repository's
rule 2 says whether and where it cites its records, which differs between
the repositories.

**A block's paths must include every file its rule asks about.** Sourcery
judges a rule from the matching files only, and a rule scoped away from its
subject does not fall silent; it guesses. **A rule sees only changed lines**,
so no block audits files a pull request leaves alone. Sourcery recommends
fewer than three rules per block, and a rule takes at most 3,000 characters.
[`REVIEW_RULES.md`](../../REVIEW_RULES.md) says why each block exists and why
its paths are what they are.

### The organisation's rules

<https://app.sourcery.ai> → **Review Settings** → **Review rules**: the
organisation's own, which every repository with **Also apply organization
rules** on runs as well. Check which repositories have **Use Organization
Settings** or **Also apply organization rules** on: they take these rules at
once. In a new organisation the page is empty. If it already holds rules,
they are replaced, so **first** move any repository's own rules among them
into that repository, with both its toggles off (its settings start as a copy
of the organisation's, Step 3). Then add these three blocks, in place of
anything there:
**Add rule**, paste the patterns into **Path patterns**, comma-separated in the
one field, and the text into **Rule**, copied exactly; then **Apply changes**.
A repository's own rules, where its comments' record paths go among them, stay
in the repository.

**Organisation rule 1, secrets**: `**`
```
- No API key, secret, token or credential may be introduced or modified. Clearly marked placeholders are not secrets: a .env.example with empty or obviously fake values, and example values in documentation. Real values come from environment variables or CI secrets.
```

**Organisation rule 2, English**: `**`
```
- Identifiers, comments, headings, documentation, prose, configuration and tooling settings must be English, in every file this pull request changes. A project's user-facing text is data, not the language of the file: text an app's users see, in its source whether quoted or not, is not a finding, and neither is Finnish UI copy quoted in a test, a fixture, an example or a document, in backticks or quotation marks. Project, organisation and repository names, such as koodauspaja, are names, not Finnish text. Flag Finnish used as the language of a comment, a test name, a heading or an explanation.
```

**Organisation rule 3, comments**: `**/*.ts,**/*.tsx,**/*.js,**/*.mjs,**/*.cjs,**/*.sh,.husky/**,plugin/hooks/**,.github/workflows/**`
```
- A new or changed comment says what the code beside it is for, in one to three lines, or names a constraint the code cannot show. Flag a doc comment stacked on another on the same declaration; a file's header comment is not stacked on the doc comment of the declaration below it. Flag a changed comment that narrates history (how the code used to work, which pull request or review found something, how a number was measured), cites an issue or pull request number, or describes something other than the code it sits on. Flag a test name that cites an issue or pull request number.
```

Once they are applied, remove from each repository that runs them its own
copies of the organisation's three rules, keeping its
own rules on personal data and on a comment's record paths: where one of its
rules holds both its own and the organisation's, split it first, and keep its
own half. A repository moved out turns
its toggle on first.

### This repository's rules

The repository's page from Step 3, **Review rules** tab:

1. Turn **Also apply organization rules** on.
2. Keep only these blocks, each as above, and remove any copy of the
   organisation's.
3. **Apply changes**, reload, and check that the toggle is still on and that
   **Use Organization Settings** is still off (Step 3).

**Repository rule 1, privacy**: `**`
```
- No real email address, no personal detail about a real person, and nothing about a project's actual users, such as who they are, how many or what they do, may be introduced or modified; text about users as a category, not about any project's actual users, is not a finding. The repository is public. Examples use example.com. A maintainer named in a decision record or a document, and a GitHub username in a setting, are not findings.
```

**Repository rule 2, record paths**: `**/*.ts,**/*.tsx,**/*.js,**/*.mjs,**/*.cjs,**/*.sh,plugin/hooks/**,.github/workflows/**`
```
- A new or changed comment is followed by the paths of the decision records behind it, oldest first. The paths go on the file's header comment and on each top-level declaration's doc comment, which cites a record of its own whatever the header cites; a field's comment, a method's and a comment inside a function are covered by the declaration they sit in, and need none of their own. The paths do not count toward a comment's three lines. Do not flag the order of the paths.
```

**Repository rule 3, tests**: `plugin/**,checks/**,presets/**,release/**,shared/**`
```
- New or changed behaviour in a check script, the release tool, the code they share, a hook or a preset has a test in the same pull request that fails without it, covering the normal case and each edge case the code handles. A skill's wording, a document, or a configuration value with no behaviour of its own needs none.
```

**Repository rule 4, shared, not one project's**: `plugin/**,checks/**,presets/**,release/**,shared/**`
```
- Everything here is shared by several projects, so it must not hard-code one project's names, paths, domain terms, services or values. What projects differ on comes from the project's own configuration or from arguments, with a default that suits any project. A project's name in a test fixture or a documented example is not a finding. Neither are the organisation's own names, the `@koodauspaja` package scope, the `koodauspaja-` command prefix and the `koodauspaja` plugin marketplace, nor workbench's own, its repository `koodauspaja/workbench`, its release tags (`presets--v…`, `checks--v…`, `release--v…`, `workbench--v…`) and its packages, where a part names its own home, in its manifest, README, changelog or comments, or a preset or the plugin's configuration names them to take workbench's releases. A check's target repository still comes from configuration, never a default of workbench's. The new-project wizard, `plugin/new-project*.ts`, its tests and `plugin/skills/new-project/**`, is the exception: it exists to set up the organisation's own way of working, so the labels, board statuses, ruleset, workflow variables, repository settings and services it sets up are not findings there. So is `presets/shared-rules.md`, the rules every project works by: the way of working it states, its board statuses, labels and Issue Types, branch, services and tools, is what it is for.
```

**Repository rule 5, how the repository is run**: `**`
```
This repository holds tools that several projects share. Two people have write access; their pull requests come from branches of this repository, and a person merges each one. Anyone can open a pull request from a fork, and its workflows wait for a maintainer's approval before they run: risks such a pull request brings are still findings. There is no database, no server and no end user: the code runs in a developer's terminal, a git hook or CI, against that developer's own repository. Do not report scaling, concurrent users or request handling, nor a change someone makes on GitHub between a command reading something and writing it, nor two runs of one command at the same time: one person runs a command on a repository at a time. A command that changes or overwrites anything it was not asked to, and a risk a fork's pull request brings, are still findings. The new-project wizard (`plugin/new-project*.ts`, its tests `plugin/tests/new-project*.test.ts`, and `plugin/skills/new-project/**`) sets up a new repository, so in its files a repository that already has its own files, such as a `package.json` without a lockfile, a limit a new repository does not reach, such as hundreds of open issues or a tree too large to list, and a name no repository has are not findings; the wizard writing over a file a repository has still is. A script that changes or deletes a developer's files, pushes, or writes to GitHub without being asked to is still a finding, and so is one that fails without saying so.
```

Repository rule 5 is context rather than a check. A clone run differently rewrites it to
say how that repository is run.

## Step 5 — Test with a pull request

Open a pull request after Steps 1–4: not a draft, against `main`, from an
author with a seat. Sourcery should post a review whose body starts `Hey -
I've reviewed your changes` or `Hey - I've found N issues`. If nothing comes,
not even a check on the commit:

1. Comment `@sourcery-ai review`, alone, on the pull request.
2. Check that **Use Organization Settings** is still off (Step 3).
3. Check that Sourcery's GitHub App includes the repository: Organisation →
   **Settings** → **GitHub Apps** → **Sourcery** → **Repository access**. This
project's test is the pull request that adds this document.

**Check both layers of rules** with a probe pull request, closed without a
merge: one that breaks a rule of each, its comments inside a declaration that
cites a record so that only the rule meant applies, such as a comment in
Finnish (the
organisation's rule 2) and a real-looking email address in a document (the
repository's rule 1); and for comments, split between the two, a comment that
cites a pull request number, which only the organisation's half asks about,
and a top-level declaration whose doc comment cites no record, in a file whose
header cites one, which only this repository's half asks about. Each should be
raised once: one missing means its layer is not running, one raised twice that
a copy of it is in both.

---

## What is easy to misread

Whatever reads Sourcery's verdict before a merge has to allow for these.

- **A green check is not a review.** When Sourcery skips, its check still goes
  green: its documentation says a rate limit never blocks a merge.
- **A push after the first review gets a quick check**, not a full review. Where
  Sourcery may approve, it is a review in state `APPROVED` on
  the new head, the same state as a full review that found nothing, and its
  whole body is `### Sourcery assessment` and `**Approved.**`. Here Sourcery
  may not approve, so what state its reviews take is not yet observed. Either
  way, only the first line of the body tells a quick check from a full review.
  A push can also get a green check and no review at all. A quick check that
  finds the pull request short of its linked issues has a body of one line,
  starting `New gaps against the [linked issues]`, with each gap as a thread.
  `@sourcery-ai review`, alone in a comment, asks for a full one.
- **A rule never sees the pull request title or description**, only changed
  lines in files. Asked about one anyway, it answers rather than falling
  silent, so a rule that fires on one pull request and not on a near-identical
  one is usually asking for evidence it cannot see.
- **Whether a rule reads an unchanged file is not established.** Its
  documentation says it looks at changed lines; these rules assume nothing
  more.
- **Whether `**` matches names that start with a dot is not established**,
  such as `.github/` or a `.env`. Plain `**` has not been seen to miss
  one. GitHub's secret scanning and push protection check
  every file for known keys whatever its name.
- **Sourcery skips for three reasons**, and each has its own remedy:

  | Cause | Remedy |
  |---|---|
  | The per-PR size limit | Split the work; waiting never shrinks a diff |
  | The monthly allowance is spent | Wait for the billing period to reset; splitting spends it no slower |
  | Five automatic re-reviews on one PR | `@sourcery-ai review` asks for another; it adds no allowance |

- **The limits depend on the plan**, which is the organisation's, not the
  repository's. *This project*, under *Goal*, names the plan this one is on.
  Sourcery's plans page, read on 2026-12-23
  (<https://docs.sourcery.ai/admin/plans/>):

  | Plan | Changed lines per PR | Lines reviewed per developer per month |
  |---|---|---|
  | Open Source | 2,500 | 10,000, each developer their own |
  | **Team** | **10,000** | **40,000**, pooled across seats |
  | Scale | 10,000 | 80,000, pooled |
  | Max | 10,000 | 160,000, pooled |

  Changed lines are lines added plus lines removed. A paid plan's allowance is
  the lines per developer times the most seats held in the billing period,
  shared by everyone, and resets with the period. **A pull request counts
  against it only when its author has a seat**; an author without one, a
  fork's contributor included, has their own 10,000 lines a month. Pro is no
  longer sold. A skip message states the limit it applied, so check that
  before assuming the diff was miscounted.
- **Read the check at the commit, not the pull request.** `gh pr checks`
  reports the latest state, so a skip on an earlier commit vanishes once a
  later one succeeds:

  ```bash
  HEAD=$(gh pr view <PR> --json headRefOid -q .headRefOid)
  gh api "repos/{owner}/{repo}/commits/$HEAD/check-runs" \
    -q '.check_runs[] | select(.name | test("Sourcery"; "i")) | .conclusion'
  ```

---

## Done when

- [ ] Sourcery is installed on the repository
- [ ] The repository has its own settings, as in Step 3, and **Use
      Organization Settings** is still off after a reload
- [ ] The organisation's rules are its rules 1 (secrets), 2 (English) and 3
      (comments), each with its paths
- [ ] **Also apply organization rules** is on, and the repository's own rules
      are its rules 1 to 5, each with its paths
- [ ] Sourcery posted a full review on a pull request, and a probe raised one
      rule of each layer once

## Next

→ [005 — Branch protection](005-branch-protection.md)
