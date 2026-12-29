# 061 — The plugin's skills work without koodauspaja's board, labels or reviewer

Issue #61. Miikka asked for the skills to be offered to developers outside the
organisation, "koodauspaja first, but other's in mind as well", and started the
work on 2026-12-28: "i'd like you to continue with this issue and with 30, 31
and 57 as long as you can". It overrides `decisions/053-plugin.md` where that
record has `start-work` refuse an issue on no board, and `open-issue` fail on
a repository without one board or without a label or Issue Type, and
`decisions/057-plugin-tightening.md` where it has `open-issue` fail on a board
without `Backlog`.

## Decisions

| Decision | Why |
|---|---|
| Where the repository has koodauspaja's board, labels, Issue Types and Sourcery, every skill does what it did | The organisation's projects come first; a developer elsewhere gets the same behaviour wherever their repository has the same pieces |
| Each piece the skills use is optional: what the repository lacks is skipped, and the skill names what it skipped | A refusal over a missing column or label stops a developer who never set one up, for nothing the work needs. Naming the skip keeps it from passing unnoticed in a repository that should have had it |
| `start-work` with the issue on no board that has `Ready` and `In Progress`, or with a token that cannot read projects, makes the branch alone and names why, having asked GitHub, without the board, that the issue exists and is no pull request; on two such boards, or on any other failure to read the board, it still refuses | No board means nothing to move, and a token without the project scope, as GitHub's CLI signs in by default, cannot see one; the skip says how to grant it. Two boards mean a board to move but no telling which, which only a person can settle, and a board that failed to read may still hold a card to move |
| `open-issue` reads the repository's labels, its owner's Issue Types and its boards before opening the issue, and leaves out a label or type the repository lacks or cannot show; where no board can take the issue it is opened on none, saying why: no board with a `Status` field, several and none added it, a board without `Backlog`, or a token that cannot read projects, which it says leaves the board unknown, an auto-add being able to place the issue still. An Issue Type is left out as unreadable only on GitHub's 403 or 404; any other failure stops before opening. With no board linked it still looks for the issue twice, a board not linked to the repository being able to auto-add it | Read first, a failure leaves nothing opened to finish. GitHub refuses an issue with a label the repository lacks, a person's repository has no Issue Types, and an organisation's may not be readable to every token. An issue opened on no board, with the reason, is an issue the developer can place in a click; one reported as failed after it was opened invites a duplicate. Labels are matched without case, as GitHub matches them |
| A label is left out, never created | Asked on #61, Miikka: "skip it and say so". A label created by a command is one the project never chose |
| The verdict counts a repository as reviewed by Sourcery when the branch the pull request goes into has `.sourcery.yaml` at its tip, or at the pull request's base commit when that branch is gone, or when Sourcery has run or reviewed on the pull request; otherwise it says Sourcery does not review the repository and passes on its part | Asked on #61, Miikka agreed: "yes", to the settings file. It is read from the base, so a pull request deleting it cannot take itself out of review. Sourcery also works without the file, so a run of its own on the pull request counts too, and open-pr reads the verdict only once every check has run. Every organisation project has the file, so there a silent Sourcery is still a review missing |
| `plugin/README.md` describes the plugin to a developer who has never heard of koodauspaja: what each skill does, how to install it, and what it uses when the repository has it | The setup step is the organisation's procedure; someone deciding whether to install the plugin needs what it does for them |
| Renaming the statuses, labels or Issue Types, or another reviewer, is left until a project asks | Each would be configuration, which `decisions/053-plugin.md` keeps the plugin without; skipping what is missing serves a repository without them, and a project with its own names has not asked yet |
