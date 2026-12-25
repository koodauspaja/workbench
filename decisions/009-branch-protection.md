# 009 — Branch protection: squash by default, no approvals, no required checks yet

Setup 005, issue #9. How changes reach `main`. Miikka chose the first two
decisions on 2026-12-23.

## Decisions

| Decision | Why |
|---|---|
| Squash and rebase allowed, squash the usual one; merge commits off | Miikka: "i like squash better, allowing both is ok though". Workbench publishes releases, and one pull request as one commit on `main` is one line in a release's notes; rebase stays for a branch whose every commit is worth keeping. Linear history refuses merge commits, and taking merge off the list of methods keeps the button from offering what the ruleset refuses |
| 0 required approvals | Miikka: "keep it at 0". A change here reaches a project only through a release, in an update pull request that runs that project's checks and that a person merges, so a second approval here would mostly stop work when one person is away |
| A squash commit takes the pull request's title as its subject and its commits' messages as its body | The title already has to say what changed, by `CLAUDE.md`'s rule for commit subjects. The pull request's description holds checklists that would clutter `main`'s log |
| Deletions restricted, force pushes blocked, linear history, a pull request with 0 approvals, stale approvals dismissed, an empty bypass list, and conversations resolved; the setup warns that a skipped check satisfies a required one, and that a renamed check blocks every merge | Each closes a way `main` changes without review or loses history; a rule with a bypass is a rule someone uses on a bad day. The two warnings are the ways a required check fails without anyone noticing |
| No required status checks yet, so no up-to-date requirement yet | A check can be required only once it has reported, and a required check that never reports blocks every merge. Sourcery has ignored this repository so far (#7), and CI arrives in setup 007. GitHub offers **Require branches to be up to date** only inside the required-checks rule, so it comes with the first check |
| No `release` ruleset | A release ruleset protects a branch a project deploys from. Whether workbench needs a release branch is for the distribution step |
| Verify by reading back the rules first, then a direct push of a commit built with `git commit-tree` on the latest `main` | Reading back first shows whether the rules are in force before anything is pushed. An empty commit made with `git commit` also commits whatever is staged, and one made on local `main` can carry unfinished work; either reaches `main` if the ruleset is not in force. `git commit-tree` builds the commit from `main`'s own tree and touches nothing local |
