# 032 — Sourcery's shared rules live at the organisation level

Chore #32. Each repository kept its own copy of the rules the three share, and
the organisation's rules were footy-trends' app rules, so workbench and
treenivihko turned **Also apply organization rules** off
(`decisions/007-sourcery-rules.md`). Sourcery's documentation, read on
2026-12-25, mentions an organisation's review rules but says neither how they
are set nor how they combine with a repository's.

## Decisions

| Decision | Why |
|---|---|
| The organisation's rules are secrets, English and comments: workbench's blocks 1 (its secrets line), 2 and 3, worded as before | Miikka: "secrets, English and comments". The stricter union: all three repositories hold these conventions, footy-trends and workbench as rules, and treenivihko, which kept English and comments as `CLAUDE.md` conventions, gains them as rules |
| Workbench's own rules are its privacy line, blocks 4, 5 and 6; each block keeps its number, block 1 split between the layers | Privacy differs between the repositories (no email addresses here, no child's data in treenivihko); the numbers stay so that earlier records' references to a block still hold |
| The organisation's text is kept in workbench's setup 004 | Workbench holds what the repositories share, and the dashboard is no record |
| Workbench switches first, footy-trends and treenivihko after, each in an issue of its own (koodauspaja/footy-trends#947, koodauspaja/treenivihko#128) | Miikka: "an issue in each app", then "we can complete workbench fully, i can hold the development in footy-trends until that": footy-trends takes no pull requests while the organisation's rules stop being its own, and its rules are written in its setup 004 |
| Both layers are checked by a probe pull request that breaks one rule of each, closed without a merge | Sourcery does not document how the layers combine: a rule missing, or raised twice, shows only on a real review |
