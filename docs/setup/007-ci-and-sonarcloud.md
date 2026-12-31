# 007 — CI and SonarCloud

## Goal

Every pull request to `main` from the people named in setup 001, and every
push to `main`, runs what `npm run verify` runs, and SonarCloud analyses the
code with its unit coverage. Those two checks and Sourcery's must pass before a
merge. The workflow and its configuration arrive with the clone.

This project: SonarCloud organisation `koodauspaja`, project key
`koodauspaja_workbench`.

| What | Where |
|---|---|
| The workflows | `.github/workflows/ci.yml`, and the checks of a pull request's own text in `.github/workflows/pull-request-text.yml`; each calls its shared workflow, `shared-ci.yml` and `shared-pull-request-text.yml`, which a project calls by release (`ci/README.md`) |
| What SonarCloud analyses, and leaves out of coverage | `sonar-project.properties` |

---

## Step 1 — The SonarCloud project

In the browser:

1. <https://sonarcloud.io> → **Log in with GitHub**.
2. Top right, the **✚** menu → **Analyze new project**.
3. Pick the organisation, tick the repository, and click **Set up**. If the
   repository is not in the list, SonarCloud's GitHub app cannot see it:
   GitHub → organisation **Settings** → **GitHub Apps** → **SonarQube Cloud** →
   **Configure** → **Repository access** → add it, then reload SonarCloud's
   page. A public repository is on the free plan.
4. **New code definition**: **Number of days**, `30`, then **Create project**.
   It decides only what `main`'s view in SonarCloud calls new; a pull request
   is always judged on its own changes. The distribution step may move it to
   release versions.
5. As the analysis method, choose **With GitHub Actions**. SonarCloud shows a
   token: copy it for Step 2. Do not copy the example workflow or properties
   it shows; this repository has its own.
6. Project → **Administration** → **Analysis Method**: turn **Automatic
   Analysis** off. With both on, SonarCloud refuses the CI analysis, and the
   check fails.
7. Project → **Policies** → **Quality profiles** → the **Language-specific**
   tab: set every language listed to **Sonar way comprehensive**, which has
   more rules than the default. The change saves itself.

## Step 2 — The token

Store it as a repository secret. `gh` reads it from a prompt, so it never
lands in the shell's history:

```bash
gh secret set SONAR_TOKEN --repo <your-org>/<your-repo>
```

## Step 3 — Name your project

In `sonar-project.properties`, set `sonar.projectKey` and `sonar.organization`
to yours. They are not secrets.

## Step 4 — Run it

Open a pull request. Four checks run, and Sourcery's beside them. Each runs
in a shared workflow, so GitHub names it after the job that calls it too:
`CI / Lint, types and unit tests`, `CI / SonarCloud scan`,
`Pull request text / Commit messages` and `Pull request text / Issue checkboxes`.
In workbench the check commands run from source, as below; a project runs the
same ones from its `@koodauspaja/checks`, installed from its lockfile with no
install scripts. The scan is told SonarCloud's address, whatever
`sonar-project.properties` says:

| Check | Runs | Fails when |
|---|---|---|
| `CI / Lint, types and unit tests` | the exact npm in `package.json`'s `packageManager`, `npm ci --ignore-scripts`, then `npm run verify`; on a release pull request, from a `release/` branch, with every commit fetched, also `node release/release-pr.ts --check` (setup 009) | as `npm run verify` would, or a release pull request no longer holds what `main` plans |
| `CI / SonarCloud scan` | the analysis, with the first check's coverage report, then the strict gate, `node checks/sonar-gate.ts <pull request number \| branch <commit>>`, the branch pushed, which also runs by hand from a clone | SonarCloud's quality gate fails, or SonarCloud holds anything at all |
| `Pull request text / Commit messages` | the pull request text workflow, on a pull request only, run again when the pull request is edited: `node checks/commit-subject.ts <base>..<head>` on every commit it adds, and `--subject` on its title, which a squash merge makes the subject on `main` | a subject or the title names the review it answers instead of the change (`CLAUDE.md`) |
| `Pull request text / Issue checkboxes` | the same workflow and runs, with a read-only token for issues and pull requests: the exact npm, `npm ci --ignore-scripts --omit=dev` for its Markdown parser, then `node checks/issue-boxes.ts <pull request number>`, which also runs by hand with `GITHUB_REPOSITORY` set. An edit to an issue starts nothing, so a box ticked after the pull request opened needs the job re-run | a box on an issue the pull request closes is neither ticked nor explained after an em dash in bold (`CLAUDE.md`) |

**SonarCloud's built-in Sonar way gate**, the only one the free plan has,
judges new code by ratings, so a single minor finding can pass it. So after the
scan the strict gate reads SonarCloud's findings itself and fails on any issue,
security hotspot or duplicated line it holds: for a pull request, that pull
request's; for a push, the pushed branch's at the commit just analysed, so a rule
SonarCloud adds later fails the next push. A finding waived in SonarCloud's
interface still counts: a finding that is wrong for the code is ignored in
`sonar-project.properties`, with its reason. The gate needs no token, the
project being public, and names every finding it fails on.

Coverage needs no Sonar limit: the first check already fails below 100%.
SonarCloud measures coverage over the same files as Vitest, the parts and the
code they share, so the two cannot disagree.

**Both checks run only for the people named in setup 001's
`OWNER_USERNAME` and `COLLABORATOR_USERNAME`, and for Renovate**: both the
person who started the run and, on a pull request, the one who opened it. For
anyone else the first check's first step fails, before their code is checked
out, since a skipped required check would count as passed. The scan needs the
first check, so it is skipped then; the failed first check, required too,
blocks the merge. The SonarCloud job installs no
dependency, so no package's code runs beside `SONAR_TOKEN`.

## Step 5 — Require the checks

A check can be required only once it has reported, so after Step 4's run set
the `required_status_checks` rule of `main`'s ruleset (setup 005), each check
tied to the app that reports it, and branches required to be up to date. The
command replaces any such rule the ruleset has, so it also renames checks:

```bash
ruleset_id=$(gh api repos/<your-org>/<your-repo>/rulesets \
  --jq '.[] | select(.name == "main") | .id')
ruleset_file=$(mktemp)
gh api "repos/<your-org>/<your-repo>/rulesets/${ruleset_id}" > "$ruleset_file"
jq '.rules = [.rules[] | select(.type != "required_status_checks")] + [{ "type": "required_status_checks", "parameters": {
      "strict_required_status_checks_policy": true,
      "do_not_enforce_on_create": false,
      "required_status_checks": [
        { "context": "CI / Lint, types and unit tests", "integration_id": 15368 },
        { "context": "CI / SonarCloud scan", "integration_id": 15368 },
        { "context": "Pull request text / Commit messages", "integration_id": 15368 },
        { "context": "Pull request text / Issue checkboxes", "integration_id": 15368 },
        { "context": "Sourcery review", "integration_id": 48477 } ] } }]
    | {name, target, enforcement, conditions, rules, bypass_actors}' "$ruleset_file" \
  | gh api -X PUT "repos/<your-org>/<your-repo>/rulesets/${ruleset_id}" --input - \
  --jq '[.rules[].type]'
rm "$ruleset_file"
```

`15368` is the GitHub Actions app, and `48477` Sourcery's. Tying a check to its
app means a status of the same name from anywhere else does not count.

A job that is renamed stops reporting under its old name and blocks every
merge, so a rename updates the ruleset in the same pull request.

## A project calls the shared CI

A project other than workbench keeps no copy of the workflows: its own two
call workbench's at a release, `ci--v<version>`, pinned to the commit the tag
names. `ci/README.md` gives both callers and what the project needs; its
required checks take the same names as above.

---

## Done when

- [ ] The SonarCloud project exists, with Automatic Analysis off and every
      language on Sonar way comprehensive
- [ ] `SONAR_TOKEN` is a repository secret
- [ ] The four checks pass on a pull request, with Sourcery's
- [ ] `main`'s ruleset requires all five, with branches up to date

## Next

→ [008 — Renovate](008-renovate.md)
