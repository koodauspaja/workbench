# 088 — Review rule 5 says the new-project wizard sets up a new repository

Chore #88. On the new-project wizard's files (#74), Sourcery opened 50 threads
in four rounds, and about 30 of them repeated, reworded, cases that a
repository the wizard sets up does not have: its own `package.json` or
lockfile, hundreds of open issues, a tree too large to list, names such as
`node_modules`. Each was answered as such. Miikka: "yes, file the chore", then
"88". This record adds to repository rule 5 (`decisions/007-sourcery-rules.md`,
`decisions/078-review-rule-races.md`), which stay as they were.

## Decisions

| Decision | Why |
|---|---|
| Rule 5 says that in the wizard's files, a repository that already has its own files, a limit a new repository does not reach, and a name no repository has are not findings | The wizard is for a new repository, agreed as such on #30; guarding against an old one's leftovers adds code for a case it is not for, and every review raised them again |
| The wizard writing over a file a repository has stays a finding | That is the one way the wizard could harm a repository someone has already started, and the issue forbids it |
| The paths are the wizard's own, as in rule 4's exception (`decisions/076-wizard-review-rule.md`) | Elsewhere, a command meeting an existing repository is the normal case |
| The rule's text changes in setup 004 and `REVIEW_RULES.md` in one pull request, and on Sourcery's dashboard by hand once it merges | As `CLAUDE.md` asks of every rule change |
