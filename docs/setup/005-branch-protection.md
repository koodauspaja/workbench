# 005 — Branch protection

## Goal

A change reaches `main` only through a pull request, with linear history.
Nobody can force-push to `main` or delete it, administrators included.

This project: one ruleset named `main`, on the default branch, with no
required status checks yet (Step 3).

---

## Step 1 — Repository merge settings

Repository → **Settings** → **General** → **Pull Requests**:

| Setting | Value | Why |
|---|---|---|
| Allow merge commits | Off | Linear history (Step 2) would refuse them anyway |
| Allow squash merging | On, **Default to pull request title** for the title, **Default to commit messages** for the description | The usual way here: one pull request, one commit on `main`, which is one line in a release's notes |
| Allow rebase merging | On | For a branch whose every commit is worth keeping as written |
| Automatically delete head branches | On | |

```bash
gh api repos/<your-org>/<your-repo> -X PATCH \
  -F allow_merge_commit=false -F allow_squash_merge=true \
  -F allow_rebase_merge=true -F delete_branch_on_merge=true \
  -f squash_merge_commit_title=PR_TITLE \
  -f squash_merge_commit_message=COMMIT_MESSAGES
```

A squashed pull request's title becomes the commit's subject on `main`, so
`CLAUDE.md`'s rule for commit subjects holds for the title too.

## Step 2 — Create the ruleset

Repository → **Settings** → **Rules** → **Rulesets** → **New branch ruleset**,
or from the command line: save the JSON below as `ruleset-main.json`, then

```bash
gh api repos/<your-org>/<your-repo>/rulesets -X POST --input ruleset-main.json
```

| Setting | Value | Why |
|---|---|---|
| Target | The default branch (`~DEFAULT_BRANCH`) | Feature branches stay free to rebase and force-push |
| Bypass list | Empty | The rules hold for administrators too |
| Restrict deletions | On | |
| Block force pushes | On | |
| Require linear history | On | `main` reads as one line, and each commit on it builds |
| Require a pull request | On, **0** approvals | Below |
| Dismiss stale approvals on push | On | Inert at 0 approvals; right if approvals are ever required |
| Require conversation resolution | On | The one part of reading the review threads that GitHub can enforce |
| Allowed merge methods | Squash, rebase | As Step 1 |
| Require status checks | None yet | Step 3 |

**Zero approvals is deliberate.** Two people may work here, and a required
approval would stop either of them landing their own work whenever the other is
away. A change here does not reach the projects that use it on merge: they take
it only through a release, in an update pull request that runs their own checks
and that a person merges. The human gate on this repository is the merge itself,
which a ruleset cannot enforce, since anyone with write access can merge;
`CLAUDE.md` holds the rule that Claude merges only when told to.

```json
{
  "name": "main",
  "target": "branch",
  "enforcement": "active",
  "conditions": { "ref_name": { "include": ["~DEFAULT_BRANCH"], "exclude": [] } },
  "bypass_actors": [],
  "rules": [
    { "type": "deletion" },
    { "type": "non_fast_forward" },
    { "type": "required_linear_history" },
    { "type": "pull_request", "parameters": {
        "required_approving_review_count": 0,
        "dismiss_stale_reviews_on_push": true,
        "require_code_owner_review": false,
        "require_last_push_approval": false,
        "required_review_thread_resolution": true,
        "allowed_merge_methods": ["squash", "rebase"] } }
  ]
}
```

GitHub adds `require_extra_approval_for_unattributed_changes: true` to the
pull request rule by itself. It is inert at 0 approvals.

## Step 3 — Required status checks, once they have reported

None are required yet. A check can be required only by its name, which exists
once it has run on a pull request here, and a required check that never reports
blocks every merge. Sourcery has not reported on this repository yet, and CI
arrives in setup 007.

When the first check has reported, add a `required_status_checks` rule to the
ruleset, with **Require branches to be up to date before merging** on: GitHub
offers that setting only as part of this rule, so it waits for the first check.
Name each check with its app's id, so a check of the same name from anything
else does not count:

```json
{ "type": "required_status_checks", "parameters": {
    "strict_required_status_checks_policy": true,
    "do_not_enforce_on_create": false,
    "required_status_checks": [ { "context": "Sourcery review", "integration_id": 48477 } ] } }
```

`Sourcery review` and `48477` are the name and app id of Sourcery's check as
it reports in treenivihko, read on 2026-12-23. Read them again from the first
check it reports here before adding the rule:

```bash
gh api "repos/<your-org>/<your-repo>/commits/<sha>/check-runs" \
  --jq '.check_runs[] | {name, app_id: .app.id}'
```

Setup 007 adds CI's checks beside it.

**A satisfied check is not a passed one.** GitHub accepts `success`, `skipped`
and `neutral` alike, and Sourcery reports `skipped` when it declines a review:
over its size limit, out of allowance, or past its re-review limit. So a green
merge box is not proof that Sourcery reviewed anything, and the same holds for
any check that can skip itself, such as a job behind a path filter or an actor
filter. Read the review itself before a merge
(`docs/setup/004-sourcery-setup.md`, *What is easy to misread*).

**A required check that stops reporting blocks every merge**, for example after
a CI job is renamed. A rename updates the ruleset in the same pull request.

## Step 4 — Verify

Read back what applies to `main`. Not `branches/main/protection`, which covers
only classic branch protection and answers 404 for a ruleset; a 404 there says
nothing about whether `main` is protected:

```bash
gh api repos/<your-org>/<your-repo>/rules/branches/main \
  --jq '.[] | .type + " " + ((.parameters // {}) | tostring)'
ruleset_id=$(gh api repos/<your-org>/<your-repo>/rulesets \
  --jq '.[] | select(.name == "main") | .id')
gh api "repos/<your-org>/<your-repo>/rulesets/${ruleset_id}" \
  --jq '{enforcement, target, bypass_actors, current_user_can_bypass}'
```

The first lists `deletion`, `non_fast_forward`, `required_linear_history` and
`pull_request`, with its settings as in Step 2, and later
`required_status_checks`. The second says `active` on `branch`, with
`bypass_actors` empty and `current_user_can_bypass` `never`: someone the
ruleset lets bypass it would not be refused, and their test push would land.

**Only if the read-back shows all of this**, try a direct push. If the ruleset
were not in force, this push would land on `main` and could only be taken back
with a pull request, so the read-back comes first. The test commit is built on
the remote's latest `main`, so a rejection cannot come from a stale base, and
with `git commit-tree`, which takes `main`'s own tree and touches neither the
working tree, the index nor any branch, so nothing staged can slip into it and
nothing is left behind locally:

```bash
git fetch origin main &&
  test_commit=$(git commit-tree "origin/main^{tree}" -p origin/main \
    -m "test: direct push to main should be rejected") &&
  git push origin "${test_commit}:refs/heads/main"
# remote: - Changes must be made through a pull request.
```

The `&&` matter: if the fetch fails, nothing is built and nothing is pushed.
The braces matter in zsh, the default shell on macOS, where `$test_commit:r`
would be read as a modifier and mangle the ref.

---

## Done when

- [ ] Merge commits are off, squash and rebase are on, and head branches are
      deleted on merge
- [ ] The ruleset `main` is active, with the rules in Step 2
- [ ] A direct push to `main` is rejected
- [ ] Each required check is added once it has reported (Step 3)

## Next

→ [006 — Project init](006-project-init.md)
