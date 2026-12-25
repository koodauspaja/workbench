# 009 — Releases and distribution

## Goal

Each part is released with its own version, and other projects install a
pinned version and take updates through Renovate. A release is a version bump
in a normal pull request: merging it tags the version, publishes it, and
writes its GitHub release. The workflow arrives with the clone.

| Part | Published as | A project pins it in |
|---|---|---|
| `presets/` | npm `@koodauspaja/presets`; the Renovate preset by tag | `package.json`, and `renovate.json`'s `extends` |
| `checks/` | npm `@koodauspaja/checks`, built to JavaScript, one command per check | `package.json` |
| `plugin/` | the Claude Code plugin `workbench`, from its first feature | `.claude/settings.json`, by release tag |

Release tags are `<name>--v<version>`: `presets--v0.1.0`, `checks--v…`,
`workbench--v…`, the shape Claude Code reads a plugin's versions from.

Each part ships with a `README.md` saying what it is and how a project uses
it, and an npm part names `keywords` for npm's search, from its first release;
each part's tests fail without them.

| What | Where |
|---|---|
| The workflow | `.github/workflows/release.yml` |
| A part's version | its manifest: `presets/package.json`, `checks/package.json`, `plugin/.claude-plugin/plugin.json` |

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
the presets; the checks' is the same with its name and folder):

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

1. In a pull request, raise the version in the part's manifest. Patch, minor
   or major is chosen by whoever makes the release, until a tool computes it
   from the commits. Below 1.0.0 a breaking change raises the minor; 1.0.0 is
   a decision that the part is stable.
2. Merge it, as any pull request.
3. `Release` runs on the push to `main`. It first builds the checks to
   JavaScript in a job that can write nothing, since Node runs no TypeScript
   from an installed package. Then, for each part whose version has no tag
   yet, it publishes an npm part, tags the merge `<name>--v<version>`, and
   creates the GitHub release with notes GitHub writes from the pull requests
   merged since the part's previous release (a part's first release says only
   that). A part already released is skipped, so a rerun finishes what a
   failed run started.

**The workflow's limits**, until the release tool handles them with tests:

- Release a part one version bump at a time. GitHub keeps one waiting release
  run and cancels an older waiting one, so a second bump of the same part
  merged while the first still waits would leave the first unreleased.
- Rerun a failed release before the part's next bump. Rerun after a newer
  version is out, an npm part that never reached npm is refused there, below
  `latest`, and the run stops with nothing tagged and the later parts not
  reached; one already on npm, or the plugin, which has no npm step, is tagged
  and given a GitHub release as an older version.
- No pre-release versions (`1.0.0-rc.1`): the workflow orders tags with
  `sort -V`, which puts `1.0.0` before them.
- Never create a `<name>--v…` tag by hand. The workflow takes an existing tag
  as the release's, whatever commit it points at, and the ruleset lets nobody
  delete one, so a stray tag stays for good.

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
commit-subject check from it, as the package's `README.md` shows. The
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
- [ ] A merged version bump published the package with provenance, tagged it,
      and created its GitHub release

## Next

This is the last setup step. New projects start from what these steps built.
