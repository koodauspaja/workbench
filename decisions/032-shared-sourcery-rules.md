# 032 — Sourcery's shared rules live at the organisation level

Chore #32. Review rules that every repository of the organisation holds were
kept as a copy in each repository, and copies drift: the reason workbench
exists. This overrides `decisions/007-sourcery-rules.md`'s decision to leave
the organisation's rules off, which held while they were one repository's
own. Sourcery's documentation, read on 2026-12-25, mentions an
organisation's review rules, but says neither how they are set nor how they
combine with a repository's.

## Decisions

| Decision | Why |
|---|---|
| The organisation's rules are secrets, English, and what a comment is: the secrets line of the old block 1, block 2, and of block 3 what any repository asks of a comment, that it says what the code is for, narrates no history, cites no issue or pull request, is not stacked on another doc comment, and that no test name cites an issue or pull request | Miikka: "secrets, English and comments". These hold for any public repository whose code is written for its next reader: a leaked secret cannot be taken back, one language keeps code and documents readable to everyone who works on them, and a comment that narrates history or points at a closed pull request stops being true the day after it is written |
| Whether a comment cites its records, and where, stays each repository's own: workbench's, on the file's header and on each top-level declaration, is rule 2 in its own layer | Miikka: "share the core, keep placement local", then "share only what a comment is". Both placements serve a reader, and a rule that imposed one would flag nearly every changed function in a repository that uses the other. Every sentence about record paths written for the shared half misfired in some repository's convention, since a prose rule cannot reliably defer to the other layer; with none, the halves cannot clash |
| The organisation's comment paths cover TypeScript, JavaScript, shell, the workflows, and extensionless git hooks in `.husky/` and `plugin/hooks/`; generated files, such as a migration tool's SQL, are left out | Each has comments a reader depends on, and a hook often has no extension. A generated file's markers are the tool's, not comments anyone wrote, and would raise a finding on every generated migration |
| Workbench's own rules are privacy, a comment's record paths, tests, nothing hard-coding one project, and how it is run; each layer numbers its rules from 1, as the dashboard lists them, and `REVIEW_RULES.md` maps the old six blocks onto them | What counts as personal data depends on what a repository holds and who its users are, so privacy is each repository's own. Numbers kept across the layers left gaps the dashboard does not show (a repository's "rule 1, then rule 3"), which made the setup hard to follow; the map keeps earlier records' references to a block readable |
| The English rule's exemption covers text an app's users see, in its source whether quoted or not, as well as Finnish quoted in tests and documents; workbench's record-paths half leaves the paths out of a comment's three lines | Rules shared by every repository must hold in each: an app's interface text sits in its source. A message only developers see is no user's text, and stays English. The paths are workbench's own addition, so its own half allows for them |
| The organisation's text is kept in workbench's setup 004 | Workbench holds what the repositories share, and the dashboard is no record |
| A repository's own rules that sit at the organisation level move into that repository before the organisation's rules are replaced | Replacing them first would leave that repository's pull requests reviewed without its own rules |
| Both layers are checked by a probe pull request that breaks one rule of each, and the comment rules split between them, closed without a merge | Sourcery does not document how the layers combine: a rule missing, raised twice, or two halves of a block disagreeing shows only on a real review. The probe raised each of its four broken rules once, the organisation's findings quoting the organisation's text; it also showed the comment rule reading a file's header comment as stacked on the first declaration's doc comment, which the rule now rules out |
