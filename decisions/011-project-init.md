# 011 — Project init: Node 26, presets from day one, no setup script

Setup 006, issue #11. Workbench's tooling. Miikka chose the first three
decisions on 2026-12-23.

## Decisions

| Decision | Why |
|---|---|
| Node 26 or later, npm 12 or later | Miikka first chose to support Node 24 as well, since treenivihko runs on it; then: "we can use 26 only, i'll update the treenivihko soon". Footy-trends already requires 26 |
| No setup script; the setup is commands in setup 006 | Miikka: "commands in the doc", "aiming for a simplest possible setup". The setup is three commands, with no database, container or keys. Footy-trends' script and `INSTALL.md` pay off for its many services |
| Workbench's own lint and TypeScript settings are the presets in `presets/` | Miikka: "presets from day one". Workbench is to give new projects an easy start, and the presets are what they start from; running on them every day tests them, and private copies would drift from them |
| The presets are `presets/biome-base.json` and `presets/tsconfig-base.json`, not `biome.json` and `tsconfig.json` | Biome reads any `biome.json` below the root as a nested root configuration and refuses to run. `-base` on both keeps the pair alike |
| The presets take the stricter of both apps' settings, without their Next.js, React and Tailwind parts | Both: the recommended rules, unused variables, `any` and `console` as errors, the same strict compiler options. Footy-trends adds import cycles as errors; treenivihko makes a non-null assertion an error where footy-trends warns. An app adds its framework's settings on top |
| `esModuleInterop` left out of the TypeScript preset, though both apps set it | Miikka asked what it does. Its emit half does nothing under `noEmit`, and TypeScript 7 gives its type half by default: without it, a default import of a CommonJS-style module (`import path from "node:path"`) still type-checks. A preset holds only settings that change something, since every new project inherits each line |
| `engine-strict` and `save-exact` in `.npmrc`; npm pinned in `packageManager`; install scripts only by `allowScripts` | `engine-strict` is treenivihko's, `save-exact` and the pinned npm are footy-trends'; `allowScripts` both. `fsevents@2.3.3` is approved, as in both apps |
| Coverage lists the parts' source files, so a file no test imports counts as 0% | Treenivihko's way. It enforces `CLAUDE.md`'s rule without footy-trends' `coverage-gaps` script, which comes, merged with treenivihko's coverage plan, with the checks package |
| A shuffled second run in `verify` | Footy-trends'. It catches a test that passes only after another |
| Tools at their latest versions: Biome 2.6.12, TypeScript 7.1.2, Vitest 5.1.2 | Footy-trends is on TypeScript 7, treenivihko on 6; both on Vitest 5 and Biome 2.6 |
| Tests are found by the same file types coverage counts | So a test written as `.test.mjs` runs, and is not counted as uncovered source |
| The TypeScript preset is for type checking: `noEmit` and `allowImportingTsExtensions` | Workbench runs TypeScript without compiling it, and Node 26 runs it directly. A project that compiles to JavaScript sets `noEmit` to `false` and `allowImportingTsExtensions` to `false` together, since TypeScript allows the second only without output. Whether the checks package compiles is for the distribution step |
| `passWithNoTests` until the first test | No part has code yet, and Vitest fails a run that finds no test. The first test removes it, so a wrong test pattern cannot pass silently later |
