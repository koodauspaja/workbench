# 025 — Releases and distribution: a version bump, published on merge

Setup 009, issue #25. Miikka chose the first six decisions on 2026-12-24,
after the releases-not-main decision of 2026-12-23 (each part versioned, the
apps pinning a version and updating through Renovate). Footy-trends' release
flow was read (`skills/release.md`, `release.yml`, `scripts/release/`): it
promotes an app to the branch production deploys from, with a version
computed from commit subjects and one approval. Treenivihko has none.

## Decisions

| Decision | Why |
|---|---|
| The checks and presets are published to the public npm registry, as `@koodauspaja/checks` and `@koodauspaja/presets` | Miikka: "public npm". npm cannot install a package from a subfolder of a git repository, and Biome and TypeScript find a shared configuration through an installed package. GitHub Packages needs a token to install even a public package, in every project and its CI |
| npm parts are published by trusted publishing; publishing by token is disallowed once it works | The workflow proves itself to npm through GitHub's OIDC, so no npm token is stored anywhere, and each version carries provenance naming this repository. npm sets it up only for a package that exists, so each package's first version is a placeholder `0.0.0`, published once by hand |
| A release is a version bump in a normal pull request; merging it publishes, tags and writes the GitHub release | Miikka: "version bump in a normal PR". No release tool and no extra token, and the release goes through the same checks and merge as any change. release-please was weighed: the pull requests it opens with the workflow's token start no CI, so our required checks would never run on them without a token or app of its own |
| The next version is computed by a tool built here, which footy-trends can use too; until it exists, whoever releases picks it | Miikka: "i want the version calculation done here, and be another tool for example for the footy-trends". A feature of its own, from footy-trends' `scripts/release/`, per part |
| An app pins the plugin by release tag, and release tags are protected from moving or deletion | Miikka: "tag with protected tags". A tag reads as a version in the app's settings, where a commit id would not, and JSON has no comment to name it; the ruleset makes the tag as fixed as a commit. Creating a tag stays open, for the workflow |
| The presets are released now, as 0.1.0 | Miikka: "publish presets as 0.1.0". A release path that has never run hides its mistakes until the apps depend on it. Below 1.0.0, as footy-trends' rule has it: 1.0.0 says a part is stable, a decision rather than a count |
| The names: npm `@koodauspaja/presets` and `@koodauspaja/checks`; the plugin `workbench` in the marketplace `koodauspaja`; tags `<name>--v<version>` | Miikka: "names are good". The marketplace is the organisation's, to hold more plugins; Claude Code resolves a plugin's version ranges against tags of that shape, and the npm parts follow it |
| A release needs no approval | Miikka: "zero approvals". Each app takes a new version through its own Renovate pull request, which a person there merges after its CI, so a bad release reaches no project unread; footy-trends' approval guards a deploy, which nothing here does |
| The workflow releases each part whose version is not yet tagged, skipping what is already published, tagged or released | So a rerun finishes what a failed run started, and a push with no version change does nothing. One workflow file, since npm's trusted publisher names it |
| The release notes are GitHub's, written from the pull requests merged since the part's previous tag; a part's first release says only that it is the first | Pull request titles already say what changed (`CLAUDE.md`), so a changelog file would repeat them. With no previous tag of the part, GitHub would start from the latest release of another part |
| Releases run one at a time, and a part is released one version bump at a time | GitHub keeps one waiting run per concurrency group and cancels an older waiting one, so a second bump of a part merged while the first waits would leave the first unreleased; releases are rare and made by hand, so the setup doc says so rather than the workflow replaying history |
| The shared Renovate preset reads a project's preset reference `presets--v<version>` as that version | Renovate's preset manager takes the whole tag as the current version, which no versioning can read, so a project would stay on its first tag; a regular-expression versioning reads it, and passes over the other parts' tags |
| The shared Renovate preset proposes an app's next plugin tag, and proposes workbench's own releases without the 14-day wait | Renovate has no manager for a plugin pin in `.claude/settings.json`, so a custom one reads the tag. The 14-day age is for releases nobody here has read; ours were reviewed and merged here, and a tag carries no release date, which the preset would otherwise hold for good |
| `presets/package.json` says `"type": "module"` | It is the nearest `package.json` to the presets' tests, and without it TypeScript's `nodenext` reads them as CommonJS and refuses their imports |
| The plugin's marketplace and manifest arrive with its first feature | An empty plugin has nothing to install; the workflow already releases it once its manifest exists |
