# 009 — Releases and distribution

## Goal

Each part is released with its own version and changelog, and other projects
install a pinned version and take updates through Renovate. A release is the
pull request the release tool opens, with each changed part's version computed
from its commits: merging it publishes each part, tags it, and writes its
GitHub release. The workflow and the tool arrive with the clone.

| Part | Published as | A project pins it in |
|---|---|---|
| `presets/` | npm `@koodauspaja/presets`; the Renovate preset by tag | `package.json`, and `renovate.json`'s `extends` |
| `checks/` | npm `@koodauspaja/checks`, built to JavaScript, one command per check | `package.json` |
| `release/` | npm `@koodauspaja/release`, built to JavaScript, one command per step of a release | `package.json` |
| `plugin/` | the Claude Code plugin `workbench` (setup 010) | `.claude/settings.json`, by release tag |
| `ci/` | the shared CI workflows in `.github/workflows/`, by tag (setup 007) | its own workflows, at the commit a release tag names |

Release tags are `<name>--v<version>`: `presets--v0.1.0`, `checks--v…`,
`release--v…`, `workbench--v…`, `ci--v…`, the shape Claude Code reads a plugin's
versions from.

Each part ships with a `README.md` saying what it is and how a project uses
it, and a `CHANGELOG.md` the release tool writes; an npm part names `keywords`
for npm's search, from its first release; each part's tests fail without them.

| What | Where |
|---|---|
| The workflow | `.github/workflows/release.yml` |
| The parts, as the release tool reads them | `release-parts.json` |
| A part's version | its manifest: `presets/package.json`, `checks/package.json`, `release/package.json`, `.claude-plugin/plugin.json` |

---

## Step 1 — An npm organisation

In the browser:

1. <https://www.npmjs.com/signup>: create an account, if you have none.
2. Avatar, top right → **Account** → **Two-Factor Authentication**: turn it on.
3. Avatar → **Add Organization**: name it after the scope (here `koodauspaja`),
   choose the free **Unlimited public packages** plan, and **Create**. Skip
   inviting members for now.

## Step 2 — A placeholder for each npm package

npm sets up trusted publishing (Step 3) only for a package that exists, so the
first version of each package is a placeholder, published once by hand from a
folder outside the repository that holds only this `package.json` (shown for
the presets; the checks' and the release tool's are the same with their name
and folder):

```json
{
  "name": "@koodauspaja/presets",
  "version": "0.0.0",
  "description": "Placeholder that lets npm set up trusted publishing; the first release is 0.1.0.",
  "license": "MIT",
  "repository": {
    "type": "git",
    "url": "git+https://github.com/koodauspaja/workbench.git",
    "directory": "presets"
  },
  "files": []
}
```

```bash
npm login
npm publish --access public
```

## Step 3 — Trusted publishing, and no tokens

For each package, on npmjs.com:

1. The package → **Settings** → **Trusted Publisher** → **GitHub Actions**:
   organisation `koodauspaja`, repository `workbench`, workflow filename
   `release.yml`, environment empty. Under **Allowed actions**, `npm stage
   publish` is always allowed: tick **Allow `npm publish`**, though npm marks it
   not recommended, and leave **Allow `npm dist-tag`** unticked. Staged
   publishing would hold each version for an approval on npm, where here the
   merge of the version bump is the approval (`decisions/025-releases.md`).
   Save, and check the publisher's **Permissions** list `npm publish`.
2. Same page, **Publishing access**: **Require two-factor authentication and
   disallow tokens** → **Update Package Settings**. Only the workflow can
   publish the package from now on.

The workflow then publishes through GitHub's identity token, with no npm token
stored anywhere, and each version carries provenance naming the repository and
the commit. A new trusted publisher must publish within two days, or it
expires and is set up again.

## Step 4 — Protect the release tags

A project pins a version by its tag, so a tag must never move:

```bash
gh api -X POST repos/<your-org>/<your-repo>/rulesets --input - <<'EOF'
{
  "name": "release tags",
  "target": "tag",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["refs/tags/*--v*"], "exclude": [] } },
  "rules": [ { "type": "deletion" }, { "type": "update" } ],
  "bypass_actors": []
}
EOF
```

Creating a tag stays open, so the workflow can tag a release; moving or
deleting one is refused, for everyone.

## Step 5 — Make a release

1. From a clone of `main`, with GitHub's CLI signed in:

   ```bash
   npm run release:pr -- --dry-run
   npm run release:pr
   ```

   The first shows each part's next version, why, and the changes going into
   it; the second opens the release pull request from `release/main`,
   committing each changed part's new version and changelog entry there. An
   entry's wording may be edited on the pull request; its pull requests and
   the versions may not, and neither may any other file or anything else in
   a manifest. Running the command
   again refuses to drop such an edit unless given `-- --force`. The version
   follows the commits since the part's latest release: a breaking change
   raises the major, below 1.0.0 the minor; a `feat` the minor; anything else
   the patch (`release/README.md`). The working tree is left as it is.
   `-- --pre rc` makes a pre-release.
2. Merge it, as any pull request. It has no issue: a release holds only what
   came through its own. If a pull request is merged into `main` while it is
   open, CI fails it until `npm run release:pr` runs again, which rebuilds it
   from `main` as it is then; **Update branch** does not.
3. `Release` runs on the push to `main`. It first builds the checks and the
   release tool to JavaScript in a job that can write nothing, since Node runs
   no TypeScript from an installed package. Then the release tool, run from
   source, publishes each npm part whose version is not yet released, tags
   the merge `<name>--v<version>`, and creates the GitHub release from the
   part's changelog entry.

What the release tool handles, with a test each:

- A rerun finishes what a failed run started: what is published, tagged or
  released is not done again.
- A version below one already released is refused, and the other parts are
  still released.
- A pre-release (`1.0.0-rc.1`) is ordered before its release, published under
  npm's `next` dist-tag, never `latest`, and marked as a pre-release on GitHub.
- A version is tagged on the commit that set it. A later run, tagged or not,
  finishes it only while the part's files are as that commit has them;
  otherwise the part is refused.
- No release pull request opens while a version in a manifest is not yet
  released, or is tagged without its GitHub release, so no version bump waits
  behind another: GitHub keeps one waiting release run and cancels an older
  waiting one.
- A release pull request that no longer holds what `main` plans, whose parts
  changed on `main` since it was opened, or that changes any file but a
  changelog or a manifest's version, fails CI, so nothing ships unlisted.

Check it:

```bash
npm view @koodauspaja/presets@<version> dist.attestations.provenance
gh release view presets--v<version>
```

## Step 6 — How a project uses each part

**The presets:**

```bash
npm install --save-dev --save-exact @koodauspaja/presets
```

```jsonc
// biome.json
{ "extends": ["@koodauspaja/presets/biome"] }
// tsconfig.json
{ "extends": "@koodauspaja/presets/tsconfig-base.json" }
// renovate.json
{ "extends": ["github>koodauspaja/workbench//presets/renovate-base#presets--v0.1.0"] }
```

The TypeScript preset needs `"type": "module"` in the project's `package.json`
(setup 006). Renovate proposes new versions of the package and, reading the
version out of `presets--v…`, of the preset's tag, and the preset proposes
workbench's own releases without its 14-day wait, since each was reviewed here.

**The checks:**

```bash
npm install --save-dev --save-exact @koodauspaja/checks
```

```json
{
  "scripts": {
    "check:sonar": "koodauspaja-sonar-gate",
    "check:commits": "koodauspaja-commit-subject",
    "check:boxes": "koodauspaja-issue-boxes"
  }
}
```

Each command takes the arguments its check takes in workbench. A CI job that
holds a secret installs nothing: it fetches the package alone, at the version
and hash `package-lock.json` records, and runs the Sonar gate or the
commit-subject check from it, as the package's `README.md` shows.

**The release tool:**

```bash
npm install --save-dev --save-exact @koodauspaja/release
```

The project lists its parts in `release-parts.json` at its root, opens a
release with `npx koodauspaja-release-pr`, and runs `koodauspaja-release` in
its release workflow, fetching the package alone, as the package's
`README.md` shows. The
issue-box check reads Markdown with the package's parser, so it runs where the
package is installed.

**The plugin**, once released: the project's `.claude/settings.json` names
the marketplace at a release tag and enables the plugin, and the shared
Renovate preset proposes the next tag:

```json
{
  "extraKnownMarketplaces": {
    "koodauspaja": {
      "source": { "source": "github", "repo": "koodauspaja/workbench", "ref": "workbench--v0.1.0" }
    }
  },
  "enabledPlugins": { "workbench@koodauspaja": true }
}
```

---

## Done when

- [ ] The npm organisation exists, and each package has trusted publishing
      with tokens disallowed
- [ ] The release-tag ruleset is active
- [ ] A merged release pull request published the package with provenance,
      tagged it, and created its GitHub release from its changelog entry

## Next

[Setup 010: The plugin](010-plugin.md).
