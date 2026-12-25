# Workbench

The tools every koodauspaja project uses, kept in one place: the Claude Code
skills and hooks that carry our way of working, the check scripts that enforce
it, and the shared presets for Renovate, Biome, TypeScript and CI.

Its first users are [footy-trends](https://github.com/koodauspaja/footy-trends)
and [treenivihko](https://github.com/koodauspaja/treenivihko). Both solved the
same problems separately, and their copies drifted apart; this repository is
where the shared version lives, and each project keeps only what is its own.

**Status:** set up. The presets are published as
[`@koodauspaja/presets`](https://www.npmjs.com/package/@koodauspaja/presets)
and the checks as
[`@koodauspaja/checks`](https://www.npmjs.com/package/@koodauspaja/checks);
the plugin is released with its first feature. How a project uses each part:
its README, and [`docs/setup/009-releases.md`](docs/setup/009-releases.md), Step 6.

---

## Planned contents

| Folder | What it holds | How a project uses it |
|---|---|---|
| `plugin/` | Skills and hooks: specs, issues, starting work, self-review, pull requests | The Claude Code plugin `workbench`, pinned by release tag in `.claude/settings.json` |
| `checks/` | Check scripts: migration names and history, coverage gaps, the Sonar gate, commit subjects, comment rules, issue boxes | The npm package `@koodauspaja/checks`; the plugin's hooks call it |
| `presets/` | Renovate, Biome and TypeScript presets, and the reusable CI workflow | The npm package `@koodauspaja/presets`, which Biome and TypeScript extend; the Renovate preset by release tag |

Each part carries its own version, so a change to a skill's wording does not
make a project update its checks.

---

## How we work

The same way as the projects it serves. Every piece of work passes three
points that belong to a human: agreeing the work, authorising the start, and
merging. Work is tracked as issues on a GitHub Project board, arrives as a
pull request, and is checked by CI, SonarCloud and Sourcery before a human
merges it. Every change that decides something writes a decision record in
`decisions/`.

---

## Documentation

- How we work, in full: [`CLAUDE.md`](CLAUDE.md)
- What exists now, and how it is set: [`docs/infrastructure.md`](docs/infrastructure.md)
- Standing the infrastructure up from zero: [`docs/setup/README.md`](docs/setup/README.md)
- Why things are the way they are: [`decisions/`](decisions/)
- What Sourcery checks on each pull request it reviews: [`REVIEW_RULES.md`](REVIEW_RULES.md)

## Licence

[MIT](LICENSE)
