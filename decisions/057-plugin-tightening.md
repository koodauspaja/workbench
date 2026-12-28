# 057 — The plugin's commands, tightened after their first review

Chore #57, from the review of the pull request that added the plugin
(`decisions/053-plugin.md`), left for after it merged so that it started no
further round. Miikka started it on 2026-12-28: "i'd like you to continue
with this issue and with 30, 31 and 57 as long as you can".

## Decisions

| Decision | Why |
|---|---|
| Sourcery's verdict counts Markdown under a test folder of any common name, `test`, `tests`, `__tests__`, `spec` or `specs`, in any case, as code | A test's Markdown, such as a fixture or a snapshot, is part of the test, and the quick check says nothing about tests. Projects name their test folders differently |
| `start-work` run on an issue whose branch exists here and whose card is in `In Progress` says the work is started and switches to the branch; with the card anywhere else, the branch is refused as before | Running it again is what the skill tells a developer to do after an interruption, so a run after one that finished must not fail. A branch whose card has not started is not this start's, so it is still refused |
| Board names and file names from GitHub are printed with their control characters written out as `\u{…}` | They come from whoever named the board or the file, and printed raw, a control character can move the cursor or recolour the terminal, so what a reviewer reads could differ from what is there |
