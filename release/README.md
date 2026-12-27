# @koodauspaja/release

Releases a project's parts, each with its own version: works out each part's
next version from its commits, opens the pull request that releases them with
their versions and changelogs written, and, once that is merged, publishes,
tags and writes each GitHub release. Node 26 or later; no dependencies.

```bash
npm install --save-dev --save-exact @koodauspaja/release
```

| Command | What it does | Needs |
|---|---|---|
| `koodauspaja-next-version [--json] [--pre <id>] [<commit>]` | prints each part's next version, why, and the changes going into it, at `HEAD` or the commit named, which for an app is merged into its release branch first, as its release would hold it; `--json` gives the same as data | git |
| `koodauspaja-release-pr [--dry-run] [--pre <id>] [--force]` | fetches the branch releases are made from, and opens a pull request from `release/<branch>` that writes each changed part's new version into its manifest and a new entry at the top of its `CHANGELOG.md`, or rebuilds the one open; for an app, opens the pull request from the branch into its release branch instead, committing nothing; `--dry-run` shows it all and opens nothing; `--force` rebuilds it over changes made on it by hand | git, and GitHub's CLI signed in |
| `koodauspaja-release-pr --check` | in CI, on the release pull request: fails while its versions, or the pull requests its changelog entries list, are not what the branch it merges into now plans, while a part has commits there since the release was opened, or while it changes any file but a manifest's version or the changelog of a part it releases | git, with every commit fetched |
| `koodauspaja-release` | in the release workflow: for each part whose manifest names a version not yet released, publishes it to npm, tags the commit and writes its GitHub release from its changelog entry; for an app, on its release branch, tags each changed part at the merge with the version its commits give | git, GitHub's CLI with `GH_TOKEN`, and npm for an npm part |

The release pull request's commit is made on a branch of its own, so the
working tree, its changes and the branch checked out are left as they are.
`--pre rc` makes a pre-release, `0.2.0-rc.1`, then `-rc.2`. An entry's wording
may be edited on the pull request; the check holds only its versions and the
pull requests each entry lists.

## The settings

`release-parts.json` at the repository's root:

```json
{
  "repository": "example/project",
  "branch": "main",
  "parts": [
    { "folder": "app", "exclude": ["app/tests"] },
    { "folder": "cli", "paths": ["cli", "shared"], "exclude": ["cli/tests", "shared/tests"] },
    { "folder": "plugin", "manifest": "plugin/.claude-plugin/plugin.json" }
  ]
}
```

| Setting | Default | What it is |
|---|---|---|
| `repository` | (required) | `owner/name`, which the changelog's links point into |
| `branch` | `main` | the branch releases are made from |
| `promoteTo` | none | the branch releases are promoted into, for an app; see [An app](#an-app) |
| `labels` | none | `{ "except": [...] }`: the release pull request takes the labels of the issues its commits name, directly or through a pull request closing them, all but these |
| `board` | none | `{ "project": "owner/number", "status": "In Progress" }`: the release pull request is put on this board, in this status |
| `parts[].folder` | (required) | the part's folder, where its `CHANGELOG.md` is kept; `.` for the whole repository |
| `parts[].manifest` | `<folder>/package.json` | the JSON file holding its `name` and `version` |
| `parts[].versionFrom` | `manifest` | where its version lives: its `manifest`, or its `tags` |
| `parts[].firstVersion` | `0.1.0` | its first release's version |
| `parts[].paths` | `[<folder>]` | the paths whose commits count towards its next release |
| `parts[].exclude` | `[]` | paths among those whose commits do not, such as its tests |
| `parts[].tagPrefix` | `<name>--v` | put before the version to make its tag: `app--v1.2.0` |

A part whose manifest is a `package.json` not marked `"private": true` is
published to npm from the folder that manifest is in. npm runs outside the
checkout, with npm's registry named, so it reads no `.npmrc` of the project's,
and with no GitHub token in its environment. A manifest with version `0.0.0`,
the placeholder an npm package is first created with, is never released, and
one whose version has build metadata, `1.0.0+b`, is refused. Two parts with
the same tag prefix are refused.

## The version

From the [conventional commit](https://www.conventionalcommits.org) subjects of
the commits that touched the part's paths since its latest release:

| The commits hold | The version raises |
|---|---|
| a breaking change: `!` after the type (`feat!:`), or a `BREAKING CHANGE:` footer | the major; below 1.0.0, the minor, since 1.0.0 is a decision that the part is stable |
| a `feat` | the minor |
| anything else, a subject that is no conventional commit included | the patch |

A dependency update, scope `deps`, raises only the patch, whatever its type. A
part's first release is 0.1.0, or the `firstVersion` its settings name, never
`0.0.0` or one with build metadata. Merge commits are left out. A part with no
commit since its latest release is not released.

## The changelog

Each release's entry is headed with its version and date, then lists its
changes by kind, breaking changes first, each linking the issues its subject
names and the pull request a squash merge appends. When a part has no `CHANGELOG.md` yet, its first release pull
request writes the entries of every release it already has, from its tags.
Renovate reads the entry for the version it proposes from the folder an npm
package's `repository.directory` names, so a project's update pull request
shows what changed. Publish it with the package: list `CHANGELOG.md` in the
manifest's `files`.

## Making a release

1. `npx koodauspaja-release-pr --dry-run`, and read what it would release.
2. `npx koodauspaja-release-pr`. It opens nothing while a version in a
   manifest is not yet released, or tagged without its GitHub release, so one
   release finishes before the next.
3. Merge the pull request. The release workflow runs `koodauspaja-release`.
   If a pull request is merged into the branch while it is open, the check
   fails it until `npx koodauspaja-release-pr` runs again and rebuilds it;
   GitHub's **Update branch** does not. An entry edited on the pull request
   is only rebuilt over with `--force`, after which the edit is made again.

Every tag is annotated, naming GitHub's Actions bot in a workflow. A rerun of
the workflow finishes what a failed run started. A version below one
already released is refused, and the other parts are still released. A version
is tagged on the commit that set it, and a later run, as after a cancelled
one, releases it only while the part's paths are as that commit has them. A pre-release is published under npm's `next` dist-tag, never
`latest`, and its GitHub release is marked as a pre-release.

## In CI

On the release pull request, after the project's own checks, with every
commit fetched so each part's history since its latest release is there:

```yaml
- uses: actions/checkout@<commit>
  with:
    persist-credentials: false
    fetch-depth: ${{ startsWith(github.head_ref, 'release/') && '0' || '1' }}
# …
- name: The release matches main
  if: startsWith(github.head_ref, 'release/')
  run: npx koodauspaja-release-pr --check
```

For an app, run it on the release pull request, `if: github.head_ref ==
'main' && github.event.pull_request.head.repo.full_name == github.repository`,
with every commit fetched and `GH_TOKEN` set: it fails while the pull
request's body is not what `main` now plans, until `npx koodauspaja-release-pr`
rebuilds it. A rebuild edits only the body, so trigger the workflow on
`pull_request` with `types: [opened, synchronize, reopened, edited]` for the
check to run again. Plans for an app need the release branch fetched:
`koodauspaja-release-pr` fetches it, while `koodauspaja-next-version` fails
without it, so a job running that after a shallow checkout fetches it first.
The release pull request is planned from the merge it will make, built with
nothing checked out, so a commit on `release` that no tag covers, such as a
hotfix whose release did not finish, is listed too; after something lands on
`release`, run `npx koodauspaja-release-pr` again, since a change to the base
starts no check.

## An app

An app is deployed, not published: its version lives in its tags, and a
release promotes its main branch into a branch production deploys from.

```json
{
  "repository": "example/app",
  "promoteTo": "release",
  "labels": { "except": ["enhancement", "chore", "bug"] },
  "board": { "project": "example/2", "status": "In Progress" },
  "parts": [{ "folder": ".", "versionFrom": "tags", "tagPrefix": "v" }]
}
```

`npx koodauspaja-release-pr` then opens a pull request from `main` into
`release`, with each part's next version and notes in its body, and commits
nothing: merge it with a merge commit, so the released commit keeps the hash it
had on `main`. The release branch takes merge commits only, a hotfix's too:
a commit with one parent that `main` does not hold, a promotion squashed or
rebased or a hotfix pushed straight, is refused, since a promotion's commits
would no longer be `main`'s. Run `koodauspaja-release` on pushes to `release`, as the last
job, after the project's own gates: it tags each changed part at the merge
commit, its version and notes computed there from the commits since its latest
tag, and refuses a commit that is not on `release`. A release is planned from
the tags on `release` too, so a hotfix merged into it counts. Every
part's version lives in its tags; a promoted release takes no pre-release.

## In the release workflow

The job holds write access and npm's identity token, so it installs nothing: it
fetches the package alone, at the version and hash the project's lockfile
records, and runs the command from it. Build the project's own packages in an
earlier job that can write nothing, and download them here.

```yaml
on:
  push:
    branches: [main]

concurrency:
  group: release
  cancel-in-progress: false

jobs:
  release:
    runs-on: ubuntu-latest
    permissions:
      contents: write
      id-token: write
    steps:
      - uses: actions/checkout@<commit> # every tag, to find each part's latest release
        with:
          fetch-depth: 0
      - uses: actions/setup-node@<commit>
        with:
          node-version: 26
          registry-url: https://registry.npmjs.org
      - name: Release each part not yet released
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          entry=node_modules/@koodauspaja/release
          version=$(node -p "require('./package-lock.json').packages['$entry'].version")
          locked=$(node -p "require('./package-lock.json').packages['$entry'].integrity")
          [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "::error::package-lock.json names @koodauspaja/release at $version"; exit 1; }
          project=$PWD
          cd "$RUNNER_TEMP"
          npm pack "@koodauspaja/release@$version" --ignore-scripts \
            --registry=https://registry.npmjs.org/ --@koodauspaja:registry=https://registry.npmjs.org/ > /dev/null
          tarball="$RUNNER_TEMP/koodauspaja-release-$version.tgz"
          fetched=$(node -e 'const { createHash } = require("node:crypto"); console.log("sha512-" + createHash("sha512").update(require("node:fs").readFileSync(process.argv[1])).digest("base64"))' "$tarball")
          [ "$fetched" = "$locked" ] || { echo "::error::@koodauspaja/release@$version is not the one package-lock.json records"; exit 1; }
          tar -xzf "$tarball" -C "$RUNNER_TEMP"
          cd "$project"
          node "$RUNNER_TEMP/package/$(node -p "require('$RUNNER_TEMP/package/package.json').bin['koodauspaja-release']")"
```

The last line reads the command's file from the package's own manifest, so a
later release that moves it breaks nothing. npm publishes by
[trusted publishing](https://docs.npmjs.com/trusted-publishers), naming this
workflow's file, with no token stored.

Why each choice is as it is: `decisions/` in
[koodauspaja/workbench](https://github.com/koodauspaja/workbench).
