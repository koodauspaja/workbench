# Review rules

What Sourcery checks on each pull request it reviews, and why. The rule text
itself is in
[`docs/setup/004-sourcery-setup.md`](docs/setup/004-sourcery-setup.md), the one
copy that is pasted into the dashboard; this file explains it.

**Two layers.** The organisation's rules hold what every `koodauspaja`
repository shares, blocks 1 (secrets), 2 and 3 (what a comment is), and each
repository runs them with **Also apply organization rules** on; this
repository's own are blocks 1 (privacy), 3 (where a comment's record paths
go), 4, 5 and 6. Their text is kept here because workbench holds what
the repositories share (`decisions/032-shared-sourcery-rules.md`).

**The dashboard is what runs.** A change to a rule changes that setup document
and this file in one pull request, and the dashboard by hand once it merges:
until someone pastes the new text there, Sourcery reviews by the old.

**A review rule is kept for what nothing deterministic can check.** It answers
by judgement, so whatever a script, the linter, the type check or the coverage
threshold can enforce goes to them once they exist, and the rule shrinks to
what is left.

## The blocks

| Block | Asks | Paths | Why the paths are these |
|---|---|---|---|
| 1 | No secrets (the organisation's), no email addresses or users' personal details (this repository's) | `**` | A secret arrives in a workflow or a config file as often as in code, and an email address in a document as often as in source |
| 2 | English in every changed file; the organisation's | `**` | `docs/`, `plugin/`, `.github/` and any folder added later fall through a list of directories |
| 3 | Comments say what code is for, and cite records; no test name cites an issue (the organisation's). Where the record paths go (this repository's) | Code files: `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.sh`, `plugin/hooks/**`, and the workflows in `.github/workflows/**`; the organisation's adds `.husky/**`, where a project using husky keeps its extensionless git hooks | Each has comments, and `*.ts` alone misses `.tsx`; a git hook often has no extension at all. A workflow's comments explain its jobs and cite records like code's (setup 007). Markdown and other YAML are left out: prose, and configuration |
| 4 | New behaviour has a test | `plugin/**`, `checks/**`, `presets/**` | The parts hold their own tests, so one path covers both the code and the test it asks about |
| 5 | Nothing hard-codes one project | `plugin/**`, `checks/**`, `presets/**` | Only the parts are shared; documents and decision records name the projects on purpose. The organisation's own names (its package scope, command prefix and marketplace) and workbench's own, where a part names its home or a preset or the plugin's configuration takes its releases, are no project's, and not findings; a check's target repository still comes from configuration |
| 6 | How the repository is run, and the risks it does not have | `**` | Context for every file, since such findings land on scripts, workflows and documents alike |

**Where the two apps differ, the stricter is kept.** Blocks 2, 3 and 4 are
footy-trends' rules; treenivihko leaves the same three as conventions in its
`CLAUDE.md`. Block 1 takes footy-trends' secrets rule and adds treenivihko's
privacy rule, narrowed to what applies here: no email addresses, nothing about
a project's users. `decisions/007-sourcery-rules.md` has the full comparison.

**Block 3 is `CLAUDE.md`'s comment rule**, which footy-trends' comment check
also enforces in that repository: a declaration's doc comment cites a record
of its own, whatever the file's header cites. That placement is this
repository's half of the block. Repositories place their paths differently,
on each declaration or once in a file's header, and both serve a reader, so
the organisation's half says what a comment is and is not, and falls back to
the file's header where a repository says nothing. Whether a cited record exists is
for a script, not this rule, which cannot see an unchanged file.

**Block 5 is new.** Workbench exists because the apps' copies drifted, and a
shared script that names one app's paths or terms is how a copy starts again.
The organisation's own names, and workbench's own where a part names its home
or a preset or the plugin's configuration takes workbench's releases, are what
every project shares, not one project's, so the rule says they are not findings:
Sourcery had raised them, and each was answered as by design
(`decisions/029-block-5-own-names.md`). A check's target repository still
comes from configuration: a check falling back to workbench's is a finding.

**Block 6 is context, not a check.** In treenivihko, 13 of the first 25
findings answered without a change assumed a second writer, a fork's pull
request or overlapping merges, none of which it had. Workbench has two writers,
so it says so, and that a fork's pull request is possible, its workflows
waiting for approval; and it has no database, server or users. A
script that touches a developer's files, pushes or writes to GitHub unasked is
still reported.

**`**` is plain, as in both apps.** Whether it matches names that start with a
dot, such as `.github/` or a `.env`, is not established; neither app has been
seen to miss one. Secrets in any file are also checked by GitHub's secret
scanning and push protection, which are on (setup 001).

## What a rule sees

- **Only changed lines.** No block compares a changed file with one the pull
  request leaves alone, and whether Sourcery reads unchanged files at all is
  not established.
- **Never the pull request title or description, or the commit log.** A rule
  reads files.

## Deliberately not Sourcery rules

| Requirement | Carried by |
|---|---|
| A skill's text and the check that enforces it change together | A script, later: a rule sees only the half that changed |
| A cited decision record exists | A script, later, as footy-trends' comment check does |
| The issue linked with `Closes #N`, the decision record named | The pull request template; a rule cannot see the description |
| No secrets or personal data in a commit message, PR title or description | The author, before sending them |
| A commit's subject says what the commit changes | `CLAUDE.md`, and later a hook; a rule never sees the commit log |
| English commit messages | Convention: a rule never sees the commit log |
| 100% coverage | The coverage threshold, once the project is initialised (setup 006) |
