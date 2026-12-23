# 004 — Sourcery

## Goal

Sourcery reviews every pull request against this repository's own rules.

This project: repository `koodauspaja/workbench`, on the organisation's
Sourcery **Pro** plan, with repository settings of its own.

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
back on discards the repository's settings, with no undo. The repository's
settings replace the organisation's rather than adding to them, rules
included, so a rule every project shares is entered in each repository that
has settings of its own.

In `koodauspaja` the organisation's settings carry footy-trends' rules, which
ask about Finnish UI text, specs and data providers that this repository does
not have; hence settings of its own.

| Setting | This project |
|---|---|
| AI review comments | On |
| Review profile | Balanced, the default |
| Pull request summary | On |
| Review guide | On, with sequence diagrams |
| Tips and commands | On |
| Review draft pull requests | Off, the default |
| Base branches | `^main$` |
| Path filters | `package-lock.json` |
| Language | English |

The path filter keeps a lockfile out of the reviewed diff, where its large
changes would spend the size limits below. A dependency change still shows in
`package.json`, which is reviewed.

## Step 4 — Add the review rules

Same page, **Review rules** tab. Add each block below as a rule block: the
path patterns, then the rule text, copied exactly. The patterns are written
comma-separated, as both apps' dashboards took them; if the form asks for one
pattern per entry, enter each separately.

`**` is written with `.*` and `.github/**` beside it, because a glob's `**`
often leaves out names that start with a dot, and nothing has shown whether
Sourcery's does.

**A block's paths must include every file its rule asks about.** Sourcery
judges a rule from the matching files only, and a rule scoped away from its
subject does not fall silent; it guesses. **A rule sees only changed lines**,
so no block audits files a pull request leaves alone. Sourcery recommends
fewer than three rules per block. [`REVIEW_RULES.md`](../../REVIEW_RULES.md)
says why each block exists and why its paths are what they are.

**Block 1**: `**,.*,.github/**`
```
- No API key, secret, token or credential may be introduced or modified. Clearly marked placeholders are not secrets: a .env.example with empty or obviously fake values, and example values in documentation. Real values come from environment variables or CI secrets.
- No real email address, and nothing about a project's users, may be introduced or modified. The repository is public. Examples use example.com. A maintainer named in a decision record or a document, and a GitHub username in a setting, are not findings.
```

**Block 2**: `**,.*,.github/**`
```
- Identifiers, comments, headings, documentation, prose, configuration and tooling settings must be English, in every file this pull request changes. A project's user-facing text is data, not the language of the file: Finnish UI copy quoted in a test, a fixture, an example or a document, in backticks or quotation marks, is not a finding. Project, organisation and repository names such as koodauspaja and treenivihko are names, not Finnish text. Flag Finnish used as the language of a comment, a test name, a heading or an explanation.
```

**Block 3**: `**/*.ts,**/*.tsx,**/*.js,**/*.mjs,**/*.cjs,**/*.sh,plugin/hooks/**`
```
- A new or changed comment says what the code beside it is for, in one to three lines, or names a constraint the code cannot show, followed by the paths of the decision records behind it, oldest first. The paths go on the file's header comment and on each top-level declaration's doc comment, which cites a record of its own whatever the header cites; a field's comment, a method's and a comment inside a function are covered by the declaration they sit in. Flag a doc comment stacked on another, and a changed comment that narrates history (how the code used to work, which pull request or review found something, how a number was measured), cites an issue or pull request number, or describes something other than the code it sits on. Flag a test name that cites an issue or pull request number. Do not flag the order of the paths.
```

**Block 4**: `plugin/**,checks/**,presets/**`
```
- New or changed behaviour in a check script, a hook or a preset has a test in the same pull request that fails without it, covering the normal case and each edge case the code handles. A skill's wording, a document, or a configuration value with no behaviour of its own needs none.
```

**Block 5**: `plugin/**,checks/**,presets/**`
```
- Everything here is shared by several projects, so it must not hard-code one project's names, paths, domain terms, services or values, whether footy-trends', treenivihko's or any other's. What projects differ on comes from the project's own configuration or from arguments, with a default that suits any project. A project's name in a test fixture or a documented example is not a finding.
```

**Block 6**: `**,.*,.github/**`
```
This repository holds tools that several projects share. Two people have write access; their pull requests come from branches of this repository, and a person merges each one. Anyone can open a pull request from a fork, and its workflows wait for a maintainer's approval before they run: risks such a pull request brings are still findings. There is no database, no server and no end user: the code runs in a developer's terminal, a git hook or CI, against that developer's own repository. Do not report scaling, concurrent users or request handling. A script that changes or deletes a developer's files, pushes, or writes to GitHub without being asked to is still a finding, and so is one that fails without saying so.
```

Block 6 is context rather than a check. A clone run differently rewrites it to
say how that repository is run.

## Step 5 — Test with a pull request

Open a pull request. Within a few minutes Sourcery posts a review whose body
starts `Hey - I've reviewed your changes` or `Hey - I've found N issues`. This
project's test was the pull request that added this document.

---

## What is easy to misread

Whatever reads Sourcery's verdict before a merge has to allow for these.

- **A green check is not a review.** When Sourcery skips, its check still goes
  green: its documentation says a rate limit never blocks a merge.
- **A push after the first review gets a quick check**, not a full review. It
  is a review in state `APPROVED` on the new head, the same state as a full
  review that found nothing, but its whole body is `### Sourcery assessment`
  and `**Approved.**`. Only the first line of the body tells the two apart. A
  push can also get a green check and no review at all.
  `@sourcery-ai review`, alone in a comment, asks for a full one.
- **A rule never sees the pull request title or description**, only changed
  lines in files. Asked about one anyway, it answers rather than falling
  silent, so a rule that fires on one pull request and not on a near-identical
  one is usually asking for evidence it cannot see.
- **Whether a rule reads an unchanged file is not established.** Its
  documentation says it looks at changed lines; these rules assume nothing
  more.
- **Sourcery skips for three reasons**, and each has its own remedy:

  | Cause | Remedy |
  |---|---|
  | The per-PR size cap | Split the work; waiting never shrinks a diff |
  | The rolling seven-day budget | Wait; splitting spends it faster |
  | Five automatic re-reviews on one PR | `@sourcery-ai review` resets the count; it creates no budget |

- **The limits depend on the plan**, which is the organisation's, not the
  repository's. A public repository starts on Open Source; *This project*,
  under *Goal*, names the plan this one is on:

  | Plan | Per PR | Rolling 7 days |
  |---|---|---|
  | Open Source | 150,000 diff characters | 250,000 per developer |
  | **Pro** | **300,000** | **1,500,000** per seat |
  | Team | 500,000 | 2,500,000 per seat |

  Source: <https://docs.sourcery.ai/admin/plans/>. The seven-day budget is a
  sliding window, with no reset to wait for. A skip message states the cap it
  applied, so check that before assuming the diff was miscounted.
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
- [ ] The repository has its own settings, as in Step 3
- [ ] The six blocks are in the dashboard, each with its paths
- [ ] Sourcery posted a full review on a pull request

## Next

The next step, branch protection, is written when it is stood up.
