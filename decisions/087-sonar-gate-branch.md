# 087 — The SonarCloud gate reads the branch that was pushed

Bug #87. On a push, the shared CI ran the strict gate as `gate main <commit>`,
and the gate took only `main` as a branch, so a project whose default branch
has another name had its push checked against a branch SonarCloud does not
hold. Miikka: "go ahead with #87".

## Decisions

| Decision | Why |
|---|---|
| The gate takes any branch name where it took only `main`: `koodauspaja-sonar-gate <branch> [commit]`; a name of digits alone is a pull request, as before, and one with a leading dash or a character git does not allow is refused | `main [commit]` reads as it always did, so a project on an earlier shared CI is not broken. Digits stay a pull request, and an option cannot pass for a branch |
| The analysis read before and after, which tells a newer analysis apart, is the branch's, not `main`'s | It was always `main`'s, which is right only for `main` |
| The shared CI passes `$GITHUB_REF_NAME`, the branch pushed | A push to any default branch is then gated on its own analysis |
| A branch SonarCloud does not hold fails the gate | SonarCloud answers 404 for it, which the gate reports as a failure to read, never as nothing found |
