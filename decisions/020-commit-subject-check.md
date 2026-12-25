# 020 — Commit subjects say what changed: a check

Issue #20, the checks package's second feature. Miikka agreed its size on
2026-12-25. Footy-trends' check was read in full
(`scripts/hooks/commit-subject*.ts`, about 240 lines, and
`decisions/841-commit-subject-gate.md` there); treenivihko has the rule in its
`CLAUDE.md` and its `open-pr` skill, with no check.

## Decisions

| Decision | Why |
|---|---|
| The size: the check, a helper that finds git by its absolute path, every subject on the three repositories' `main` as test data, and a required `Commit messages` job | Miikka: "size agreed". The check came to 140 lines of code besides comments, under the agreed 200 |
| Footy-trends' seven phrase shapes, each needing the review named, read one clause at a time; the subject only | Footy-trends tested them against its whole history; a body may say which review a fix answered |
| Two of the shapes widened: "answer" and its kin take a round ("answer the second round", not a "round-trip") and up to three words before the reviewer's name ("answer the second Sourcery round") | `CLAUDE.md`'s own example of a bad subject passed footy-trends' shapes, and treenivihko's `main` holds four subjects of that form, which they missed. Across all 888 subjects on the three `main` branches, the widened shapes refuse those four and footy-trends' six and nothing else |
| Tested against every subject on the three repositories' `main`, kept in `checks/tests/fixtures/main-subjects/`; the ten known offenders must be refused and every other subject must pass | `main` is the record of what each project accepts, so a shape that refused one of its subjects would be wrong, and the offenders prove each shape catches the real mistake. The files are refreshed when the shapes change |
| Three ways to run it: a pull request's commit range, a title (`--subject`), and a commit message file (`--message`) | The range and the title are CI's; the message file is for the `commit-msg` hook, which arrives with the plugin's hooks |
| git is run from its absolute path, `GIT_EXECUTABLE` or a named place, never found through `PATH`; a range is two refs that cannot start with `-` or `.`, given after `--end-of-options`, and three dots are refused | Footy-trends finds its tools the same way; SonarCloud flagged a name looked up through `PATH` on #34. Three dots make a symmetric range, which would read the base's own commits as the pull request's |
| A range git cannot read fails, and so does an argument the check cannot read | As in footy-trends: an unread range is not a pass |
| The `Commit messages` job runs on pull requests only, with full history and Node, installing nothing and holding no token, and is a required check | It reads only git and the pull request's title, which comes through the environment, never into the script's text. Footy-trends' job is required too |
| A title edited after the last push is not checked again | The job runs on the pull request's pushes, as every job here does (`decisions/016-ci-and-sonarcloud.md`, which leaves out `edited`); footy-trends has the same gap. The title is read when the pull request is opened and on every push |
