# 029 — Block 5 leaves the organisation's and workbench's own names alone

Chore #29. Sourcery's block 5 (`decisions/007-sourcery-rules.md`) keeps the
shared parts from hard-coding one project. It raised workbench's own release
rules as findings four times on #26: the Renovate preset reading `presets--v…`
tags, proposing a project's next `workbench--v…` plugin tag, and exempting
workbench's packages from the 14-day wait. On #38 it raised the package name
`@koodauspaja/checks` and the `koodauspaja-` command prefix. Each was answered
as by design.

## Decisions

| Decision | Why |
|---|---|
| Block 5 says the organisation's own names are not findings: the `@koodauspaja` package scope, the `koodauspaja-` command prefix and the `koodauspaja` plugin marketplace | Miikka: "include the organisation's own names in #29". They are the organisation's, which every project shares, not one project's; a project's own names stay findings |
| Nor are workbench's own names, its repository `koodauspaja/workbench`, its release tags (`presets--v…`, `checks--v…`, `workbench--v…`) and its packages, where a part names its own home (its manifest, README or comments) or a preset or the plugin's configuration takes workbench's releases; a check's target repository still comes from configuration | A preset that takes workbench's releases cannot do so without naming them, and a part's manifest names the repository it lives in; the rule's text foresaw neither. Left unconditional, it would also have let a check fall back to workbench's repository as the one it acts on, the single-project default the rule exists for. The home case goes past the issue's first wording, and was added to it while building |
| The rule's text changes in setup 004 and `REVIEW_RULES.md` in one pull request, and on Sourcery's dashboard by hand once it merges | As `CLAUDE.md` asks of every rule change: the dashboard is not in the repository |
