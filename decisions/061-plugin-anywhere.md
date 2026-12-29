# 061 — The plugin's skills work without koodauspaja's board, labels or reviewer

Issue #61. Miikka asked for the skills to be offered to developers outside the
organisation, "koodauspaja first, but other's in mind as well", and started the
work on 2026-12-28: "i'd like you to continue with this issue and with 30, 31
and 57 as long as you can". It overrides `decisions/053-plugin.md` where that
record has `start-work` refuse an issue on no board, and `open-issue` fail on
a repository without one board or without a label or Issue Type.

## Decisions

| Decision | Why |
|---|---|
| Where the repository has koodauspaja's board, labels, Issue Types and Sourcery, every skill does what it did | The organisation's projects come first; a developer elsewhere gets the same behaviour wherever their repository has the same pieces |
| Each piece the skills use is optional: what the repository lacks is skipped, and the skill names what it skipped | A refusal over a missing column or label stops a developer who never set one up, for nothing the work needs. Naming the skip keeps it from passing unnoticed in a repository that should have had it |
| `start-work` with the issue on no board that has `Ready` and `In Progress` makes the branch alone; on two such boards it still refuses | No board means nothing to move. Two boards mean a board to move but no telling which, which only a person can settle |
| `open-issue` reads the repository's labels, its owner's Issue Types and its boards before opening the issue, and leaves out a label or type the repository lacks; a repository with no board gets the issue on no board, without the wait for an auto-add | Read first, a failure leaves nothing opened to finish. GitHub refuses an issue with a label the repository lacks, and a person's repository has no Issue Types at all. With no board there is no auto-add to wait for, so the wait would only cost seconds. Labels are matched without case, as GitHub matches them |
| A label is left out, never created | Asked on #61, Miikka: "skip it and say so". A label created by a command is one the project never chose |
| The verdict counts a repository as reviewed by Sourcery when the pull request's head has `.sourcery.yaml`; without it, the verdict says Sourcery does not review the repository and passes on its part | Asked on #61, Miikka agreed: "yes". The settings file is what a repository keeps when it uses Sourcery, so its presence tells a repository without Sourcery from a review that has not come. Every organisation project has one, so there a silent Sourcery is still a review missing |
| `plugin/README.md` describes the plugin to a developer who has never heard of koodauspaja: what each skill does, how to install it, and what it uses when the repository has it | The setup step is the organisation's procedure; someone deciding whether to install the plugin needs what it does for them |
| Renaming the statuses, labels or Issue Types, or another reviewer, is left until a project asks | Each would be configuration, which `decisions/053-plugin.md` keeps the plugin without; skipping what is missing serves a repository without them, and a project with its own names has not asked yet |
