# 080 — The shared rules ship with the presets, and a project pulls them in

Issue #80. While agreeing the new-project wizard's files (#74), Miikka chose
that a new project's `CLAUDE.md` pulls the rules every project shares in
rather than copying them: "pull them in", then "own issues" for this piece,
and "go ahead with #80".

## Decisions

| Decision | Why |
|---|---|
| The rules are one file, `presets/shared-rules.md`, published with `@koodauspaja/presets` | Every project already installs the presets for Biome and TypeScript, so the rules need no new package, and Renovate moves them with the rest. A copy in each project drifts, which is what workbench exists to stop |
| A project pulls them in with Claude Code's import, `@node_modules/@koodauspaja/presets/shared-rules.md`, in its own `CLAUDE.md`, and adds below it what is particular to it | The import is Claude Code's own way to compose instructions; the project's file stays its own |
| Workbench's `CLAUDE.md` pulls them in from `presets/shared-rules.md`, holding no copy, and a test says so | Workbench reads the same text it publishes, so a rule is tried here before any project takes it, and a copy cannot creep back |
| The file is the section as it was, with a heading and a sentence saying what it is, and two rules made conditional: the release pull request's exception holds in a project that releases with `@koodauspaja/release`, and the `Issue checkboxes` check's behaviour where CI runs it | Otherwise the rules moved unchanged, as they were written to. Those two named workbench's own machinery, which a project that pulls the rules in may not have |
| Repository review rule 4 names `presets/shared-rules.md` beside the wizard as its exception: the way of working it states, its board statuses, labels and Issue Types, branch, services and tools, is not a finding there | The file exists to state the organisation's way of working, as the wizard exists to set it up (`decisions/076-wizard-review-rule.md`). Miikka: "yes, add it to the exception in #82". The rule's text changes on Sourcery's dashboard by hand once this merges |
| The README says the rules load only after `npm install`, since Claude Code skips a missing file without saying so | A session on a fresh clone would otherwise run without the human gates, and nothing would warn of it |
