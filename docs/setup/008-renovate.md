# 008 — Renovate

## Goal

Dependency updates arrive as pull requests on a weekly schedule, and go
through the same checks and the same human merge as any other change. The
settings are a shared preset that this repository's own configuration
extends; both arrive with the clone.

| What | Where |
|---|---|
| The shared settings, for every koodauspaja project | `presets/renovate-base.json` |
| This repository's configuration: the preset, and its own holds | `renovate.json` |
| The test that holds both to what they promise | `presets/tests/renovate.test.ts` |

---

## Step 1 — What the configuration does

`renovate.json` extends `local>koodauspaja/workbench//presets/renovate-base`,
which Renovate reads from `presets/renovate-base.json` on the default branch,
so a change to the preset takes effect once it is merged.

| Setting | Value | Why |
|---|---|---|
| Schedule | Monday before 07:00, Helsinki | Updates arrive together at the start of the week |
| Limits | 10 open, 2 an hour | A big release day does not flood the board |
| Label | `dependencies` | |
| Minimum release age | 14 days, and a release with no timestamp is held too | A compromised release is usually found and pulled within days, and Renovate's pull requests run CI with the repository's secrets |
| Lockfile maintenance | On | Moves the dependencies `package.json` alone never moves |
| Automerge | Off, Renovate's default | Every update gets CI, SonarCloud, Sourcery and a human merge |
| GitHub Actions | Every update waits for approval in the Dependency Dashboard | A job runs its actions beside its secrets; a release is read before it runs |
| A Node major in `.nvmrc` | Waits for approval, and only even-numbered lines are proposed | `engines` and the `@types/node` hold move with it, by hand |
| `@types/node` | Below the Node line after the one `.nvmrc` names (this repository's own rule) | The types follow the Node that runs the code; the test fails when the two disagree |

The npm that CI installs is read from `package.json`'s `packageManager`, which
Renovate updates by itself, so no custom manager is needed for it.

To check a change to either file before pushing it, with Renovate's own
validator:

```bash
npm_config_engine_strict=false \
  npm exec --yes --ignore-scripts --package=renovate@<version> -- \
  renovate-config-validator --strict --no-global presets/renovate-base.json
npm_config_engine_strict=false \
  npm exec --yes --ignore-scripts --package=renovate@<version> -- \
  renovate-config-validator --strict
```

`--no-global` reads the preset as a repository's configuration rather than a
self-hosted one; `--strict` also fails on a setting Renovate would migrate.
Renovate asks for a newer patch of Node than `.nvmrc` may give, so the
project's `engine-strict` is turned off for this command alone. Without its
install scripts the validator checks regular expressions with JavaScript's
engine instead of RE2, and says so.

## Step 2 — Install the app

**Only once `renovate.json` is on `main`.** Renovate reads its configuration
from the default branch; installed before it is there, Renovate finds none and
opens an onboarding pull request. Close that one if it comes: the committed
file is the configuration.

1. <https://github.com/apps/renovate> → **Configure** (or **Install**, if it is
   not on the organisation yet) → the organisation.
2. Under **Repository access**, keep **Only select repositories**, open
   **Select repositories**, and add the repository.
3. **Save**.

## Step 3 — What its pull requests and issue get

CI's actor check lets `renovate[bot]` through, beside setup 001's two people,
so its pull requests run every required check. They have no issue, which
`CLAUDE.md` names as the exception to its rule; a fix one needs in order to
pass is a commit on its own branch.

Renovate also opens a **Dependency Dashboard** issue listing what is pending,
held for approval or failing, labelled `chore`; the board's auto-add puts it
in `Backlog`, where it stays. Renovate cannot set an Issue Type, so set it to
Task once, when the issue first appears:

```bash
gh api -X PATCH repos/<your-org>/<your-repo>/issues/<N> -f type=Task
```

**Approving a held update**: open the Dependency Dashboard issue, read the
release (for an action, its changes and the commit its tag points at), then
tick its box. Renovate opens the pull request on its next run.

---

## Done when

- [ ] The Renovate app is installed on the repository, and no onboarding pull
      request came
- [ ] The Dependency Dashboard issue exists, typed Task, and lists the GitHub
      Actions updates as waiting for approval
- [ ] Renovate's first pull requests arrive labelled `dependencies`, with every
      required check running on them

## Next

The next step, how the projects install what this one publishes, is written
when it is stood up.
