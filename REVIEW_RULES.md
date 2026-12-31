# Review rules

What Sourcery checks on each pull request it reviews, and why. The rule text
itself is in
[`docs/setup/004-sourcery-setup.md`](docs/setup/004-sourcery-setup.md), the one
copy that is pasted into the dashboard; this file explains it.

**Two layers.** The organisation's rules hold what every `koodauspaja`
repository shares: its rules 1 (secrets), 2 (English) and 3 (what a comment
is), which each repository runs with **Also apply organization rules** on.
This repository's own are its rules 1 (privacy), 2 (a comment's record
paths), 3 (tests), 4 (shared, not one project's) and 5 (how it is run). Each
layer numbers its rules from 1, as the dashboard lists them; earlier records
number them as one list of six blocks: block 1 is the organisation's rule 1
and this repository's rule 1, block 2 the organisation's rule 2, block 3 the
organisation's rule 3 and this repository's rule 2, and blocks 4, 5 and 6
this repository's rules 3, 4 and 5. Their text is kept here because workbench holds what
the repositories share (`decisions/032-shared-sourcery-rules.md`).

**The dashboard is what runs.** A change to a rule changes that setup document
and this file in one pull request, and the dashboard by hand once it merges:
until someone pastes the new text there, Sourcery reviews by the old.

**A review rule is kept for what nothing deterministic can check.** It answers
by judgement, so whatever a script, the linter, the type check or the coverage
threshold can enforce goes to them once they exist, and the rule shrinks to
what is left.

## The rules

| Rule | Asks | Paths | Why the paths are these |
|---|---|---|---|
| Organisation 1, repository 1 | No secrets (the organisation's), no email addresses, no real person's details and nothing about a project's actual users (this repository's) | `**` | A secret arrives in a workflow or a config file as often as in code, and an email address in a document as often as in source |
| Organisation 2 | English in every changed file | `**` | `docs/`, `plugin/`, `.github/` and any folder added later fall through a list of directories |
| Organisation 3, repository 2 | Comments say what code is for, narrate no history and cite no issue; no test name cites one (the organisation's). Each comment's record paths, and where they go (this repository's) | Code files: `.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`, `.sh`, `plugin/hooks/**`, and the workflows in `.github/workflows/**`; the organisation's adds `.husky/**`, where a project using husky keeps its extensionless git hooks | Each has comments, and `*.ts` alone misses `.tsx`; a git hook often has no extension at all. A workflow's comments explain its jobs and cite records like code's (setup 007). Markdown and other YAML are left out: prose, and configuration |
| Repository 3 | New behaviour has a test | `plugin/**`, `checks/**`, `presets/**`, `release/**`, `shared/**` | The parts, and the code they share, hold their own tests, so one path covers both the code and the test it asks about |
| Repository 4 | Nothing hard-codes one project, except the way of working the new-project wizard sets up and the shared rules state | `plugin/**`, `checks/**`, `presets/**`, `release/**`, `shared/**` | Only the parts, and the code they share, are shared, so only they are checked. The organisation's own names (its package scope, command prefix and marketplace) and workbench's own, where a part names its home or a preset or the plugin's configuration takes its releases, are no project's, and not findings; a check's target repository still comes from configuration |
| Repository 5 | How the repository is run, and the risks it does not have | `**` | Context for every file, since such findings land on scripts, workflows and documents alike |

**The organisation's rules and this repository's rules 1 to 3 check, on every
pull request, what a reader would otherwise have to notice**: a secret or
personal detail, which cannot be taken back once it
is public; the language; what a comment says and cites; and that new
behaviour is tested. Where `CLAUDE.md` holds the same convention, the rule is
its check. Privacy is narrowed to what applies to a repository of tools: no
email addresses, no real person's details, nothing about a project's actual
users; text about users as a category is not one.

**The comment rules are `CLAUDE.md`'s**: a declaration's doc comment cites a
record of its own, whatever the file's header cites. Citing records, and
where, is this repository's half of the block. Repositories place their paths
differently, on each declaration or once in a file's header, and both serve a
reader, so the organisation's half says only what a comment is and is not. Whether a cited record exists is
for a script, not this rule, which cannot see an unchanged file.

**Repository rule 4 keeps the parts shared.** Copies kept in each project
drift apart, and a shared script that names one project's paths or terms is
how a copy starts again.
The organisation's own names, and workbench's own where a part names its home
or a preset or the plugin's configuration takes workbench's releases, are what
every project shares, not one project's, so the rule says they are not findings:
Sourcery had raised them, and each was answered as by design
(`decisions/029-block-5-own-names.md`). A part's changelog is one of those
places: it is the part's own release history, published with its package, and
each entry the release tool writes links its pull requests in the repository.
A check's target repository still comes from configuration: a check falling
back to workbench's is a finding.

**The new-project wizard is the rule's exception.** It exists to set up the
organisation's way of working on a new repository: its labels, board statuses,
ruleset, workflow variables, repository settings and the services the checks
use. Those are what it is for, not one project's values leaking into shared
code, so in its files (`plugin/new-project*.ts`, their tests and
`plugin/skills/new-project/`) they are not findings
(`decisions/076-wizard-review-rule.md`). Everything else the rule asks still
holds there. The rules every project works by, `presets/shared-rules.md`, are
the same exception for the same reason: they state that way of working
(`decisions/080-shared-rules.md`).

**Repository rule 5 is context, not a check.** Without it, a reviewer that
assumes a typical service raises findings about a second writer, a fork's pull
request, overlapping merges, concurrent users or scale, which a repository
without them answers one by one. Workbench has two writers,
so it says so, and that a fork's pull request is possible, its workflows
waiting for approval; and it has no database, server or users. A
script that touches a developer's files, pushes or writes to GitHub unasked is
still reported.

**Nor does a command race anyone.** One person runs a command on a repository
at a time, so a change made on GitHub between a command reading something and
writing it, or a second run of the same command at once, is not a finding
(`decisions/078-review-rule-races.md`). Without the sentence, Sourcery raised
such races round after round, each answered as a limit accepted when the work
was agreed. A command that changes or overwrites what it was not asked to, and
a risk a fork's pull request brings, are still reported, and the rule's text
says so beside the exclusion.

**Nor does the wizard meet an old repository.** The new-project wizard sets up
a new repository, so in its files a repository that already has its own files,
a limit a new repository does not reach and a name no repository has are not
findings (`decisions/088-wizard-new-repository.md`). Without the sentence,
about 30 of Sourcery's 50 threads on the wizard's files were such cases,
repeated round after round. The wizard writing over a file a repository has is
still reported.

**`**` is plain.** Whether it matches names that start with a dot, such as
`.github/` or a `.env`, is not established; it has not been seen to miss one. Secrets in any file are also checked by GitHub's secret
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
| A cited decision record exists | A script, later: it can read every file, which a rule cannot |
| The issue linked with `Closes #N`, the decision record named | The pull request template; a rule cannot see the description |
| No secrets or personal data in a commit message, PR title or description | The author, before sending them |
| A commit's subject says what the commit changes | CI's `Commit messages` check (`checks/commit-subject.ts`), and later a hook; a rule never sees the commit log |
| English commit messages | Convention: a rule never sees the commit log |
| 100% coverage | The coverage threshold, once the project is initialised (setup 006) |
