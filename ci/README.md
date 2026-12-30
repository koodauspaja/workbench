# ci

The CI every koodauspaja project calls instead of keeping its own copy: two
workflows in workbench's `.github/workflows/`, released together with tags
`ci--v<version>`.

| Workflow | Its checks | What they do |
|---|---|---|
| `shared-ci.yml` | `Lint, types and unit tests`, `SonarCloud scan` | `npm run verify` on the exact npm in `packageManager`, then SonarCloud's analysis with the unit coverage and a gate that fails on anything SonarCloud holds |
| `shared-pull-request-text.yml` | `Commit messages`, `Issue checkboxes` | Each commit subject and the pull request's title say what changed; every box on an issue the pull request closes is ticked or says why not |

A project calls both from its own workflows, which say when they run, pinned
to the commit a release tag names with the tag beside it, as every action is
pinned. Renovate, through `@koodauspaja/presets`' preset, proposes each new
release:

```yaml
# .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened]
permissions:
  contents: read
  pull-requests: read
jobs:
  ci:
    name: CI
    uses: koodauspaja/workbench/.github/workflows/shared-ci.yml@<commit> # ci--v<version>
    secrets:
      SONAR_TOKEN: ${{ secrets.SONAR_TOKEN }}
```

```yaml
# .github/workflows/pull-request-text.yml
name: Pull request text
on:
  pull_request:
    branches: [main]
    types: [opened, synchronize, reopened, edited]
permissions:
  contents: read
  issues: read
  pull-requests: read
jobs:
  text:
    name: Pull request text
    uses: koodauspaja/workbench/.github/workflows/shared-pull-request-text.yml@<commit> # ci--v<version>
```

GitHub names each check after the calling job and the shared one, such as
`CI / Lint, types and unit tests`; the branch's required checks use those
names.

## What the project needs

- `.nvmrc`, and `package.json` with `packageManager` and a `verify` script
- `@koodauspaja/checks` among its exact dev dependencies, which runs the
  checks
- `sonar-project.properties`, and the secret `SONAR_TOKEN` (setup 007)
- The variables `OWNER_USERNAME` and `COLLABORATOR_USERNAME`: the checks pass
  only for the people they name, and Renovate (setup 001)
- To run the release check on a `release/` branch, `release-parts.json` and
  `@koodauspaja/release` (setup 009)

Why each is as it is: `decisions/` in
[koodauspaja/workbench](https://github.com/koodauspaja/workbench).
