# 021 — An issue's boxes are ticked or say why: a check

Issue #21, the checks package's third feature. Miikka agreed its size on
2026-12-25. Footy-trends' check was read in full
(`scripts/checks/issue-boxes*.ts`, about 140 lines, its GitHub reader, and
`decisions/463-bare-issue-boxes-fail.md` there); treenivihko has the rule in
its `open-pr` skill, with no check.

## Decisions

| Decision | Why |
|---|---|
| The size: the check, a GitHub reader in `checks/lib/`, its tests, an `Issue checkboxes` job, a required check, and the documents that name the checks | Miikka: "size agreed", at about 150 lines. It came to about 175 besides comments: the reader, and reading another repository's issue, are more than footy-trends' copy has |
| Footy-trends' rule unchanged: a box fails when it is neither ticked nor explained, and a reason is a shape, an em dash then bold, not a wording | Its record holds the reasons, each tested there against its own issues: a box that cannot be ticked honestly is meant to say so, a reason may be a sentence, a reason may wrap onto the next line, and a box inside a fence is an example |
| Every box on the issue counts, not only those under Acceptance criteria and Scope | Footy-trends reads them all; `CLAUDE.md` and treenivihko name the two sections. Workbench's templates have boxes only there, so reading every box is the stricter rule and the same one in practice |
| A closing keyword is read as GitHub documents it: any case, an optional colon, and `#N` or `owner/repository#N`, whose issue is read in its own repository | GitHub's page on linking a pull request to an issue, read on 2026-12-25: "The keywords can be followed by colons or in uppercase", and another repository's issue is `KEYWORD OWNER/REPOSITORY#ISSUE-NUMBER`. Footy-trends' pattern takes neither the colon nor the repository, so such an issue's boxes went unread |
| A pull request that closes no issue passes and says so | `CLAUDE.md` gives Renovate's pull requests, and a fix on one, no issue; a check demanding one would enforce a rule the repository does not have |
| An issue or pull request that cannot be read fails, and so does a repository written in the body that is not `owner/name` | As in footy-trends: an unread issue is not a pass. A name of only dots would walk the API's path elsewhere |
| GitHub is read over HTTPS, with a token only when one is set; the repository comes from `GITHUB_REPOSITORY`, never written into the check | Footy-trends reads it the same way, so no tool is looked up through `PATH`. A public repository needs no token, so the check runs by hand without one; footy-trends' copy named its own repository as the default, which a shared check cannot |
| An edit to an issue starts nothing: a box ticked after the pull request opened needs the job re-run by hand | Miikka: "like footy, re-run by hand". A second workflow that watched issue edits and re-ran the check would roughly double the work and need write access to checks. The advice the check prints, `CLAUDE.md`'s rule and the pull request template each say so |
| The job sits beside `Commit messages`, in `commit-messages.yml` renamed `pull-request-text.yml`, run again when the pull request is edited; it holds a read-only token for issues and pull requests, and installs nothing | Both read the pull request's own text, so both need a run that reads it as it is now: a `Closes #N` added later is read. Decision 020 names the file by its old name. The guard on an edit is the same as 020's |
