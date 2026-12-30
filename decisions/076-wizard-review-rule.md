# 076 — The new-project wizard is the exception to repository rule 4

Chore #76. Repository review rule 4 keeps the shared parts from hard-coding
one project's names, services or values (`decisions/007-sourcery-rules.md`,
as `decisions/029-block-5-own-names.md` narrowed it). This record adds an
exception to that rule; both stay as they were. On the new-project wizard's first
pull request, Sourcery raised six findings under it: the labels, the board
statuses, the `main` ruleset, the workflow variables, and the skill's
Sourcery, SonarCloud and Renovate steps. The wizard was agreed as setting up
the organisation's way of working only, so each was by design. Miikka: "the
wizard is the exception, update the review rule".

## Decisions

| Decision | Why |
|---|---|
| Rule 4 names the wizard's files, `plugin/new-project*.ts`, their tests and `plugin/skills/new-project/**`, and says the labels, board statuses, ruleset, workflow variables, repository settings and services it sets up are not findings there | Setting those up is the wizard's purpose. Making each configurable was out of the wizard's agreed scope, and without the exception every review of it raises them again |
| The exception is by file, not by kind of value | A label or status hard-coded in any other shared part is still one project's value in shared code, which the rule exists to stop |
| The rule's text changes in setup 004 and `REVIEW_RULES.md` in one pull request, and on Sourcery's dashboard by hand once it merges | As `CLAUDE.md` asks of every rule change: the dashboard is not in the repository |
