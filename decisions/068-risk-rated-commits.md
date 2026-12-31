# 068 — A commit rated low after a full review needs no other

Issue #68. Pull requests waited for a full Sourcery review of changes such as
a test or a typo, since the verdict let a quick check stand only over
Markdown. Miikka agreed it on 2026-12-31: "Claude rates its own", then "size
agreed, go ahead with #68". This record adds to the verdict's rule in
`decisions/053-plugin.md`, whose quick check stood for documentation alone;
that record stays as it was.

## Decisions

| Decision | Why |
|---|---|
| `open-pr` rates each commit pushed after the first full review, in a pull request comment, one line a commit: `Risk: low for <full commit id>: why`, or `high` | The rating stands where a person reviewing the pull request sees it and can overrule it before merging; a full commit id names exactly one commit |
| Claude rates its own commits | Miikka: "Claude rates its own"; the human still merges, with each rating in front of them |
| Low is documentation, comments, formatting, a rename that changes no behaviour, a test that weakens no test, a small fix to copy; high is logic, anything that writes data, access, secrets, a migration, a big change to what a page shows, and the rules that decide what may merge whatever their file type; in doubt, high, and a commit holding both is high | The split one project already works by, which held up there |
| The verdict passes a quick check, or silence beside a green check, when every commit since a full review the head is ahead of is rated low; a commit rated high or not rated needs a full review | A rating left out is read as the cautious one |
| Only ratings by the pull request's author count, and only when GitHub's permission for them on the repository is write, maintain or admin; a permission not read counts as none | Anyone can comment on a public repository, and the author of a fork's pull request may be an outsider, so neither may rate a commit low. An organisation member or a collaborator may still have read access alone, so their association says nothing of writing |
| Documentation is a `README` or `CHANGELOG`, or Markdown under the repository's own `docs/` or `decisions/`; never inside a test folder, a dot-folder, or a folder a plugin loads every file of as instructions (a skill's, a command's, an agent's, an output style's, a hook's), and never `CLAUDE` or `AGENTS` instructions; any other Markdown counts as code | The rules that decide what may merge are high whatever their file type, and they live in Markdown under many names and places (`CLAUDE.md`, `AGENTS.md`, review rules, `.github/`, `.claude/`, a skill's folder); naming what documentation is, rather than every rule file, leaves out none kept outside `docs/` and `decisions/`, where instructions do not belong; the rating table's low documentation is the same set, and a skill's or an agent's instructions are high |
| Documentation alone still passes without a rating | Nothing a rating would add for a change that is only text |
| The commits and comments are read only when more than documentation changed; a comparison with no file changed, as when code was changed and changed back, is not documentation | The verdict asks GitHub for no more than it needs, and an empty change hides the commits behind it |
| The commits are read in pages of 100 and counted by distinct id; where GitHub lists fewer than the comparison holds, past its 250, none counts as rated; a rating without its reason does not count | Data the verdict did not read whole, and a rating not explained, must never let a commit through |
| A commit is low only when a line of the author's comments rates it low exactly, `Risk: low for <full commit id>: why`, and no other line names it, by its id or the start of one, seven characters at least, the length git shortens ids to; any other mention, a high rating however written among them, makes it high. Ratings are read from the comments as they stand, so editing or deleting a comment changes them | Free text cannot be read for every way of writing high, so only the one form of low is read, and anything else about a commit keeps it from passing. Ordering ratings by when they were written lets a re-saved older comment undo a later one, so order plays no part. A person merging sees the comments, edits included |
| A full review a person dismissed still counts as the base the ratings are measured from | A push dismisses Sourcery's reviews too, and GitHub's answer does not say who dismissed one, so the two cannot be told apart; decision 053 accepted the same for documentation |
