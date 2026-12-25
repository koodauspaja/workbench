# 020 — Commit subjects say what changed: a check

Issue #20, the checks package's second feature. Miikka agreed its size on
2026-12-25. Footy-trends' check was read in full
(`scripts/hooks/commit-subject*.ts`, about 240 lines, and
`decisions/841-commit-subject-gate.md` there); treenivihko has the rule in its
`CLAUDE.md` and its `open-pr` skill, with no check.

## Decisions

| Decision | Why |
|---|---|
| The size: the check, a helper that finds git by its absolute path, every subject on the three repositories' `main` as test data, and a required `Commit messages` check | Miikka: "size agreed". The check came to about 140 lines of code besides comments, under the agreed 200 |
| Footy-trends' seven phrase shapes, each needing the review named, read one clause at a time; the subject only | Footy-trends tested them against its whole history; a body may say which review a fix answered |
| Footy-trends' seven unchanged, and an eighth: an answer word, then optionally an ordinal, then the reviewer's name or "review", then "round" ("answer the second Sourcery round") | Miikka: "footy's seven plus the narrow eighth". `CLAUDE.md`'s own bad example passed the seven, and treenivihko's `main` holds four subjects of that form. Widening two of the seven instead was tried and dropped: it refused "address flaky test in sonar-gate" and treenivihko's workout "rounds". The eighth needs the review beside the round, so those pass. A list ("the second and third Sourcery rounds") still passes, the clause split cutting it at "and". Footy-trends' first shape also refuses an "address … comments" within three words, as it does there |
| Tested against every subject on the three repositories' `main`, kept in `checks/tests/fixtures/main-subjects/`; the ten known offenders must be refused and every other subject must pass | `main` is the record of what each project accepts, so a shape that refused one of its subjects would be wrong, and the offenders prove each shape catches the real mistake. The files are refreshed when the shapes change |
| Three ways to run it: a pull request's commit range, a title (`--subject`), and a commit message file (`--message`) | The range and the title are CI's; the message file is for the `commit-msg` hook, which arrives with the plugin's hooks |
| git is run from its absolute path, `GIT_EXECUTABLE` or a named place, never found through `PATH`; a range is two refs that cannot start with `-` or `.`, given after `--end-of-options`, and three dots are refused | Footy-trends finds its tools the same way; SonarCloud flagged a name looked up through `PATH` on #34. Three dots make a symmetric range, which would read the base's own commits as the pull request's |
| A range git cannot read fails, and so does an argument the check cannot read | As in footy-trends: an unread range is not a pass |
| The check runs in a workflow of its own, `commit-messages.yml`, on a pull request's pushes and edits, with full history and Node, installing nothing and holding no token, as the required check `Commit messages` | A rerun reads the title the run started with, so in CI's workflow a refused title stayed refused after it was fixed; here an edit starts a new run, which reads the title as it is now. Editing reruns only this job, which takes seconds. Footy-trends' job is required too. On an edit the guard checks only the pull request's author, not who edited: Sourcery writes its summary into the description, which would otherwise fail the check, and an edit brings no code |
| In `--message` mode the subject is the first line that is not blank, a `#` line included | Footy-trends' reading. Whether git has stripped its comment lines when the `commit-msg` hook reads the file, and what the hook should skip, is settled with the hook, when the plugin installs it |
