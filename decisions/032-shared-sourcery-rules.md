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
| The organisation's rules are secrets, English, and what a comment is: block 1's secrets line, block 2, and of block 3 what any repository asks of a comment, that it says what the code is for, cites its records, narrates no history, cites no issue or pull request, is not stacked on another doc comment, and that no test name cites an issue or pull request | Miikka: "secrets, English and comments". These hold for any public repository whose code is written for its next reader: a leaked secret cannot be taken back, one language keeps code and documents readable to everyone who works on them, and a comment that narrates history or points at a closed pull request stops being true the day after it is written |
| Where a comment's record paths go stays each repository's own: workbench's, on the file's header and on each top-level declaration, is a block 3 in its own layer; a repository whose rules say nothing puts them once in the file's header | Miikka: "share the core, keep placement local". Both placements serve a reader, and a rule that imposed one would flag nearly every changed function in a repository that uses the other. A comment inside a declaration that cites its records needs none of its own under either, so the shared half says so, and a repository's own placement rule decides the rest |
| The organisation's comment paths cover TypeScript, JavaScript, shell, the workflows, and extensionless git hooks in `.husky/` and `plugin/hooks/`; generated files, such as a migration tool's SQL, are left out | Each has comments a reader depends on, and a hook often has no extension. A generated file's markers are the tool's, not comments anyone wrote, and would raise a finding on every generated migration |
| Workbench's own rules are its privacy line, block 3's placement, and blocks 4, 5 and 6; each block keeps its number, blocks 1 and 3 split between the layers | What counts as personal data depends on what a repository holds and who its users are, so privacy is each repository's own; the numbers stay so that earlier records' references to a block still hold |
| The organisation's text is kept in workbench's setup 004 | Workbench holds what the repositories share, and the dashboard is no record |
| A repository's own rules that sit at the organisation level move into that repository before the organisation's rules are replaced | Replacing them first would leave that repository's pull requests reviewed without its own rules |
| Both layers are checked by a probe pull request that breaks one rule of each, and block 3, split between them, closed without a merge | Sourcery does not document how the layers combine: a rule missing, raised twice, or two halves of a block disagreeing shows only on a real review |
