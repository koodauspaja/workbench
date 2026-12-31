# 087 — The SonarCloud gate reads the branch that was pushed

Bug #87. On a push, the shared CI ran the strict gate as `gate main <commit>`,
and the gate took only `main` as a branch, so a project whose default branch
has another name had its push checked against a branch SonarCloud does not
hold. Miikka: "go ahead with #87".

## Decisions

| Decision | Why |
|---|---|
| The gate takes any branch name where it took only `main`: `koodauspaja-sonar-gate <branch> [commit]`; with a commit, the first argument is the branch, taken as given; alone, digits are a pull request, as before, and anything else a branch | `main [commit]` reads as it always did, so a project on an earlier shared CI is not broken. The branch comes from CI's own `$GITHUB_REF_NAME`, and SonarCloud refuses one it does not hold, which fails the gate, so a check of the name's form here would only refuse what git allows; an earlier draft of this change had one, and each review found a name it judged wrongly |
| The analysis read before and after, which tells a newer analysis apart, is the branch's, not `main`'s | It was always `main`'s, which is right only for `main` |
| The shared CI passes `$GITHUB_REF_NAME`, the branch pushed | A push to any default branch is then gated on its own analysis |
| What the gate says about a branch's latest analysis names that branch | It named `main`, which misleads on any other |
| A branch SonarCloud does not hold fails the gate | SonarCloud answers 404 for it, which the gate reports as a failure to read, never as nothing found |
