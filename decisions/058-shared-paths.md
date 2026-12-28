# 058 — A part releases only when a shared file its code reaches changes

Chore #58. Miikka agreed its size on 2026-12-28: "size agreed, go ahead with
#58". Until then each part in `release-parts.json` listed the whole of
`shared/`, so a change to any shared file released every part.

## Decisions

| Decision | Why |
|---|---|
| Each part's `paths` names the shared files its code reaches, directly or through another shared file, in place of `shared` | A release of a part whose code did not change publishes the same code under a new version, with a changelog naming a feature it lacks, and every project is offered the update for nothing. The plugin's change to `shared/process.ts` and `shared/programs.ts` would have released the checks so |
| A test follows each part's imports into `shared/` and fails when what they reach differs from what its `paths` name | A list kept by hand goes stale at the first new import, and a missing file would then leave a real change unreleased. The test makes the list follow the code |
| The shared tests are no longer excluded by each part | A part's paths now name only shared source files, so the shared tests are not among them |
| The test finds imports by their shape, `from`, `import`, `import()` and `require()`, in any quotes, with comments taken out first, not with a parser | TypeScript 7, the compiler the project uses, has no JavaScript interface to parse with, and a parser of its own would be a dependency for one test. The shape would also take an import written inside a string, and asks then for one shared file too many; it would miss an import that follows, on the same line, a `//` inside a string. No part's source has either |
