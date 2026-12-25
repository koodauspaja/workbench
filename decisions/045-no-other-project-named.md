# 045 — Workbench names no other project

Chore #45. Workbench is a public library: whoever decides to use its packages,
presets or plugin should not need to know the projects it grew out of. Its
decision records, documents, review rules, templates and tests had justified
choices by what those projects did, and its commit-subject tests read their
histories.

## Decisions

| Decision | Why |
|---|---|
| Nothing in the repository names another project, and every choice is justified on its own merits | Miikka, 2026-12-25: the decisions should be justified "kind of a best practices 'out of thin air'", as if workbench had been the first project, since "this is a public library". A reason that rests on another repository asks the reader to go and read it, and stops holding when that repository changes |
| What earlier projects learned may stand as a reason, told as what it shows, unnamed | Miikka: their rules "are based on real developer experience and good development practices work, so they should justify their own case". A lesson keeps its force without its origin |
| The records that named another project were rewritten once (003, 007, 009, 011, 016, 019, 020, 021, 022, 025, 033, 037 and 039), keeping every decision they held but the commit-subject test data, decided in the next row; "Decision records are added, never edited" holds again from this record on | Miikka: "one-time rewrite of the records". Records overridden by later ones would have left every topic with two records, the first still naming the projects. Git history keeps the earlier wording |
| The commit-subject tests read workbench's own `main` and one case for each refused shape, each near-miss saying the false refusal it guards against | Miikka: "workbench's own history and cases per shape". A case that names its shape shows what the check refuses and why, which a borrowed history only implied |
| New issues and pull requests here name no other project either; work in another repository is coordinated in that repository's own issues | They are public as well, and a feature's comparison with existing versions describes each by what it does, as the feature template now asks |
| `CLAUDE.md`'s rule to read existing versions first stays, about any versions, not named ones | Reading what exists before building is how a shared version gets better than each copy; it needs no names to work |
