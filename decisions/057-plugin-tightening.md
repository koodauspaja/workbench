# 057 — The plugin's commands, tightened after their first review

Chore #57, from the review of the pull request that added the plugin
(`decisions/053-plugin.md`), left for after it merged so that it started no
further round. Miikka started it on 2026-12-28: "i'd like you to continue
with this issue and with 30, 31 and 57 as long as you can".

## Decisions

| Decision | Why |
|---|---|
| Sourcery's verdict counts Markdown under a test folder of any common name, `test`, `tests`, `__tests__`, `spec` or `specs`, in any case, as code | A test's Markdown, such as a fixture or a snapshot, is part of the test, and the quick check says nothing about tests. Projects name their test folders differently |
| `start-work` run on an issue whose branch exists here already still refuses, and when the card is in `In Progress` its refusal says to switch to the branch if this start made it; the skill says the same. It does not switch by itself | Running it again is what the skill tells a developer to do after an interruption, so the refusal must say how to go on. Whether an existing branch is this start's only the developer knows: a branch's name cannot say, since projects name branches differently and a number in a name can be a version, and a mark written into the branch's git settings, tried first, is copied with the branch, read from the user's own settings too, and breaks on a branch name with a dot, each leaving a branch resumed that is not this start's or a start that cannot finish. Saying how to switch costs one command and guesses nothing |
| Board, status and file names from GitHub are printed with control and format characters and line separators written out as `\u{…}`, and backslashes doubled | They come from whoever named the board or the file. Printed raw, a control character can move the cursor or recolour the terminal, and a direction override or a zero-width character can make `a.ts` read as Markdown, so what a reviewer reads could differ from what is there. Doubling backslashes keeps a name that spells an escape apart from one that holds the character |
