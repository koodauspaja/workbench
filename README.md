# Workbench

The tools every koodauspaja project uses, kept in one place: the Claude Code
skills and hooks that carry our way of working, the check scripts that enforce
it, and the shared presets for Renovate, Biome, TypeScript and CI.

A project takes what it shares from here, as released versions, and keeps only
what is its own: copies kept in each project drift apart, and one shared
version cannot.

**Status:** set up. The presets are published as
[`@koodauspaja/presets`](https://www.npmjs.com/package/@koodauspaja/presets)
the checks as
[`@koodauspaja/checks`](https://www.npmjs.com/package/@koodauspaja/checks),
and the release tool as
[`@koodauspaja/release`](https://www.npmjs.com/package/@koodauspaja/release);
the plugin `workbench`, in the marketplace `koodauspaja`, by its release tag.
How a project uses each part: its README,
[`docs/setup/009-releases.md`](docs/setup/009-releases.md), Step 6, and for the
plugin [`docs/setup/010-plugin.md`](docs/setup/010-plugin.md). The plugin is
for anyone: [`plugin/README.md`](plugin/README.md) says what it does and how
to install it.

---

## Planned contents

| Folder | What it holds | How a project uses it |
|---|---|---|
| `plugin/` | Skills and hooks: specs, issues, starting work, self-review, pull requests | The Claude Code plugin `workbench`, pinned by release tag in `.claude/settings.json` |
| `checks/` | Check scripts: migration names and history, coverage gaps, the Sonar gate, commit subjects, comment rules, issue boxes | The npm package `@koodauspaja/checks`; the plugin's hooks call it |
| `presets/` | Renovate, Biome and TypeScript presets, and the reusable CI workflow | The npm package `@koodauspaja/presets`, which Biome and TypeScript extend; the Renovate preset by release tag |
| `release/` | The release tool: each part's next version from its commits, the release pull request with versions and changelogs written, and the release itself | The npm package `@koodauspaja/release`, with the project's parts in `release-parts.json` |

Each part carries its own version and changelog, so a change to a skill's
wording does not make a project update its checks. `shared/` holds the code the
parts share; a part counts changes only to the shared files its code reaches.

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

- How we work, in full: [`CLAUDE.md`](CLAUDE.md), and the rules every project
  shares, which it pulls in: [`presets/shared-rules.md`](presets/shared-rules.md)
- What exists now, and how it is set: [`docs/infrastructure.md`](docs/infrastructure.md)
- Standing the infrastructure up from zero: [`docs/setup/README.md`](docs/setup/README.md)
- Why things are the way they are: [`decisions/`](decisions/)
- What Sourcery checks on each pull request it reviews: [`REVIEW_RULES.md`](REVIEW_RULES.md)

## Licence

[MIT](LICENSE)
