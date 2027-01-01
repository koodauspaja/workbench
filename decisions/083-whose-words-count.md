# 083 — A human, for the gates, is someone with write access

Issue #83. The shared rules gave agreeing, starting and merging to "a human"
without saying which, so an issue, a comment or a review from anyone could be
read as a go. Miikka agreed it on 2027-01-01: "anyone with write access",
"write access says go on the issue", "check once with GitHub", then "size
agreed, go ahead with #83", and, once review found the check answers only those with write access, "never start". This record adds to the gates of
`decisions/003-working-agreements.md` and to the rules' home in
`decisions/080-shared-rules.md`, which stay as they were.

## Decisions

| Decision | Why |
|---|---|
| A human, wherever the rules name one for a gate, is someone GitHub gives write, maintain or admin access to the repository | GitHub already knows who that is, so no project keeps a list that drifts. The verdict counts commit ratings from the same people (`decisions/068-risk-rated-commits.md`) |
| An outside contributor's own go or start does not count, in their own session either: someone with write access says go on the issue | One rule for everyone, and the issue stays the place work is agreed; the contributor could not merge anyway |
| A session whose account has no write access never starts work or merges, whoever said go: it says so and stops | GitHub answers the permission check only for an account with push access, refusing anyone else with HTTP 403, so such a session cannot tell a maintainer's go from anyone's. Miikka: "never start". The label GitHub puts on a comment's author, owner, member or collaborator, is readable by all but says nothing of writing (`decisions/068-risk-rated-commits.md`). An outsider cannot move a card on the board either; their pull request is still reviewed and merged by someone with write access |
| Claude checks once with GitHub, `gh api` on the collaborator's permission, the access of the account it runs as before taking a go, a start or a merge instruction from the chat, and the author's for words on GitHub; any other answer, or none, is not one | Without the check the rule holds only for words on GitHub, and an outside contributor's session would take their word. Asked by an account with write access, an outsider reads as `read` on a public repository, so the answer tells them apart |
| The check names the repository the issue or pull request is on, never the one the working copy's remote points to, and runs as two plain commands, the login first | In a clone of a fork, `gh`'s own `{owner}/{repo}` is the fork, where its owner is admin. A command holding another's output needs a prompt each time. The login command is in `start-work`'s `allowed-tools`; the permission read asks each time, since a pattern for it would allow any `gh api` call that starts and ends the same way |
| The check is written in the shared rules and in `start-work`'s preconditions, and `open-pr` takes a merge instruction only from someone with write access, with no code | The size agreed: a rule, not a mechanism; a check or hook enforcing it was left out of scope |
| A card in `Ready` needs no check of who moved it, in the shared rules and in `start-work`: whoever can move a card on the project's board counts | A limit accepted. GitHub's answer for an item does not say who moved it, and a board's access is its organisation's to set. Here only members can move a card, and every member has admin (`decisions/031-base-permission.md`) |
