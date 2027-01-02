# 083 — A human, for the gates, is a person with write access

Issue #83. The shared rules gave agreeing, starting and merging to "a human"
without saying which, so an issue, a comment or a review from anyone could be
read as a go. Miikka agreed it on 2027-01-01: "anyone with write access",
"write access says go on the issue", then "size agreed, go ahead with #83";
and, once review showed that checking it in prose kept failing, "shrink it,
file the command follow-up". This record adds to the gates of
`decisions/003-working-agreements.md` and to the rules' home in
`decisions/080-shared-rules.md`, which stay as they were.

## Decisions

| Decision | Why |
|---|---|
| A human, wherever the rules name one for a gate, is a person GitHub gives write, maintain or admin access to the repository the issue or pull request is on, never a fork of it | GitHub already knows who that is, so no project keeps a list that drifts. The verdict counts commit ratings from the same people (`decisions/068-risk-rated-commits.md`) |
| A bot or a machine's account never counts, whatever its access | The gates are a person's decisions (`decisions/003-working-agreements.md`); an automation with write access, such as a release or CI account, can post a comment that reads as a go |
| Words count from a human alone, in the chat as on GitHub: an outside contributor's own go or start does not count, in their own session either, and someone with write access agrees and starts the work | One rule for everyone, and the issue stays the place work is agreed; the contributor could not merge anyway |
| Nothing Claude posted is a go, a start or an instruction to merge, whatever it says, though it carries a person's login | Claude posts as the account it runs as, often a maintainer's, so what it writes looks like that person's words. Until its posts are marked, issue #98, a session tells them apart only by what it knows it wrote |
| A card in `Ready` is taken as moved by a human | GitHub does not say who moved a card, and a board's access is set apart from the repository's, so nothing here can make the move prove write access: a limit accepted |
| The rules say who counts and not how to check it; the check is a tested command of its own, issue #100 | Written out as a `gh api` procedure in the rules and skills, the check kept missing cases review found: a login the shell expands, no timeout, a fork's default repository, a bot's type, and no test |
