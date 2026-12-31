# 087 — The SonarCloud gate reads the branch that was pushed

Bug #87. On a push, the shared CI ran the strict gate as `gate main <commit>`,
and the gate took only `main` as a branch, so a project whose default branch
has another name had its push checked against a branch SonarCloud does not
hold. Miikka: "go ahead with #87".

## Decisions

| Decision | Why |
|---|---|
| The gate takes any branch name where it took only `main`: `koodauspaja-sonar-gate <branch> [commit]`; alone, a name of digits is a pull request, as before, and with a commit the first argument is always a branch; a branch is any name git allows, with no leading dash | `main [commit]` reads as it always did, so a project on an earlier shared CI is not broken. A push always passes a commit, so a branch named in digits is read as one; following git's own rules, rather than a shorter list, means no branch git takes is refused, and an option cannot pass for a branch |
| The analysis read before and after, which tells a newer analysis apart, is the branch's, not `main`'s | It was always `main`'s, which is right only for `main` |
| The shared CI passes `$GITHUB_REF_NAME`, the branch pushed | A push to any default branch is then gated on its own analysis |
| What the gate says about a branch's latest analysis names that branch | It named `main`, which misleads on any other |
| A branch SonarCloud does not hold fails the gate | SonarCloud answers 404 for it, which the gate reports as a failure to read, never as nothing found |
