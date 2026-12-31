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
| Only the pull request's author's ratings count, and a later rating of a commit stands | Anyone can comment on a public repository, so a stranger's comment must not rate a commit low; a rating can be corrected by writing it again |
| `CLAUDE.md`, a file named for rules and anything under `.github/` no longer count as documentation, though Markdown | The rules that decide what may merge are high whatever their file type, so Markdown alone must not let them pass without a rating |
| Documentation alone still passes without a rating | Nothing a rating would add for a change that is only text, and the rules above are no longer counted as text |
| The commits and comments are read only when more than documentation changed | The verdict asks GitHub for no more than it needs |
