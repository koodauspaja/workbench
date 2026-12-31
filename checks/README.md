# @koodauspaja/checks

The checks koodauspaja's projects share, one command each. Node 26 or later.

```bash
npm install --save-dev --save-exact @koodauspaja/checks
```

| Command | Fails when | Needs |
|---|---|---|
| `koodauspaja-sonar-gate <pull request number>` or `koodauspaja-sonar-gate <branch> [commit]` | SonarCloud holds any issue, security hotspot or duplicated line for the pull request, or for the branch at that commit, waived in SonarCloud or not | `sonar-project.properties` with `sonar.projectKey`, in the folder it runs in; `SONAR_TOKEN` only for a private project |
| `koodauspaja-commit-subject <base>..<head>`, `--subject <text>` or `--message <file>` | a commit subject, a pull request title or a commit message file names the review it answers instead of the change | git, for a range |
| `koodauspaja-issue-boxes <pull request number>` | a box on an issue the pull request closes is neither ticked nor explained after an em dash in bold: `- [ ] The criterion — **not ticked: why**` | `GITHUB_REPOSITORY=owner/name`; `GH_TOKEN` or `GITHUB_TOKEN` for a private repository |

Each prints what it checked, and exits 1 on a failure, on anything it could not
read, and on an API that does not answer within 30 seconds.

## In a job that holds a secret

A job that holds a token installs nothing, so no package's code runs beside it.
The Sonar gate and the commit-subject check need none of the package's
dependencies, so such a job fetches the package alone, at the version and hash
the project's lockfile records, and runs the check's command from it:

```yaml
- name: Nothing in SonarCloud
  env:
    PULL_REQUEST: ${{ github.event.pull_request.number }}
  run: |
    entry=node_modules/@koodauspaja/checks
    version=$(node -p "require('./package-lock.json').packages['$entry'].version")
    locked=$(node -p "require('./package-lock.json').packages['$entry'].integrity")
    [[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "::error::package-lock.json names @koodauspaja/checks at $version"; exit 1; }
    project=$PWD
    cd "$RUNNER_TEMP"
    npm pack "@koodauspaja/checks@$version" --ignore-scripts \
      --registry=https://registry.npmjs.org/ --@koodauspaja:registry=https://registry.npmjs.org/ > /dev/null
    tarball="$RUNNER_TEMP/koodauspaja-checks-$version.tgz"
    fetched=$(node -e 'const { createHash } = require("node:crypto"); console.log("sha512-" + createHash("sha512").update(require("node:fs").readFileSync(process.argv[1])).digest("base64"))' "$tarball")
    [ "$fetched" = "$locked" ] || { echo "::error::@koodauspaja/checks@$version is not the one package-lock.json records"; exit 1; }
    tar -xzf "$tarball" -C "$RUNNER_TEMP"
    cd "$project"
    node "$RUNNER_TEMP/package/$(node -p "require('$RUNNER_TEMP/package/package.json').bin['koodauspaja-sonar-gate']")" "$PULL_REQUEST"
```

The last line reads the check's file from the package's own manifest, so a
later release that moves it breaks nothing.

The version must be a release's, and npm runs outside the checkout with npm's
registry named, reading no `.npmrc` of the project's, so a change to the
lockfile or an `.npmrc` that got past review can point the job at no code but
a release of the package on npm, if an older one. It is no guard against the author of a pull request the job runs for,
who can change the workflow itself.
Renovate updates the version in the lockfile, and the job follows it. The
issue-box check reads Markdown with a parser, so it runs where the package is
installed.

Why each check is as it is: `decisions/` in
[koodauspaja/workbench](https://github.com/koodauspaja/workbench).
