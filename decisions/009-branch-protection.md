# 009 — Branch protection: squash by default, no approvals, no required checks yet

Setup 005, issue #9. How changes reach `main`. Miikka chose the first two
decisions on 2026-12-23.

## Decisions

| Decision | Why |
|---|---|
| Squash and rebase allowed, squash the usual one; merge commits off | Miikka: "i like squash better, allowing both is ok though". Workbench publishes releases, and one pull request as one commit on `main` is one line in a release's notes; rebase stays for a branch whose every commit is worth keeping. Both apps require linear history, which refuses merge commits; treenivihko also takes merge off the list of methods, which footy-trends' own doc recommends |
| 0 required approvals | Miikka: "keep it at 0". Both apps have 0. A change here reaches the apps only through a release, in an update pull request that runs their checks and that a person merges, so a second approval here would mostly stop work when one person is away |
| A squash commit takes the pull request's title as its subject and its commits' messages as its body | The title already has to say what changed, by `CLAUDE.md`'s rule for commit subjects. The pull request's description holds checklists that would clutter `main`'s log |
| Rules the apps share, plus each one's extra | Both: restrict deletions, block force pushes, linear history, a pull request with 0 approvals, stale approvals dismissed. Treenivihko: an empty bypass list and conversation resolution required. Footy-trends: the warning that a skipped check satisfies a required one, and that a renamed check blocks every merge |
| No required status checks yet, so no up-to-date requirement yet | A check can be required only once it has reported, and a required check that never reports blocks every merge. Sourcery has ignored this repository so far (#7), and CI arrives in setup 007. GitHub offers **Require branches to be up to date** only inside the required-checks rule, so it comes with the first check. Both apps have it on |
| No `release` ruleset | Footy-trends has one because it deploys from a `release` branch. Whether workbench needs a release branch is for the distribution step |
| Verify by reading back the rules first, then a direct push of a commit built with `git commit-tree` on the latest `main` | Treenivihko's order: read back first. Its push commits on a detached head with `git commit --allow-empty`, which also commits whatever is staged, and footy-trends' commits on local `main`; either can carry unfinished work to `main` if the ruleset is not in force. `git commit-tree` builds the commit from `main`'s own tree and touches nothing local |
