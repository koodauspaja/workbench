# 073 — The new-project wizard sets a project up on GitHub

Issue #73, the first part of #30. Miikka agreed #30 on 2026-12-29, answering
its questions: "create the repository", "way of working only", and, for the
steps that need an account in a browser, "yes" to setting everything up by
default with each such step skippable; then "yes, size agreed, go ahead with
#30".

## Decisions

| Decision | Why |
|---|---|
| A command does what GitHub's API can do; the `new-project` skill asks for the name and visibility, runs it, and walks the browser steps one at a time | The command is tested and does the same every time; the browser steps cannot be done by a command, so the skill gives their clicks and waits. Nothing is created before a person has named the repository and its visibility, since a new repository is seen by others |
| It creates the repository with a README | A repository without a commit has no default branch, and the ruleset, the labels and the board all want the repository there |
| Each step reads first and changes only what differs, and says for each what it did or that it was so already; an existing repository's own visibility is followed | Running it again after a failure, or on a repository set up by hand, must change nothing that is right, and the output must say what it found. An existing repository's visibility is a choice someone made, so the steps follow it rather than the one asked for |
| What the plan does not offer is said, and the run goes on: secret scanning, and rulesets, on a free private repository, each known by GitHub's answer: `not available` for secret scanning, `Upgrade to GitHub` for rulesets, whichever plan it names and whether reading or creating. Secret scanning GitHub accepts but leaves off is said the same way, read from its answer. Any other failure stops it | Those are limits of the plan, not faults, and the rest of the setup does not depend on them; a fault left unsaid would leave a step silently undone, and a protection reported that is not there is worse |
| The board is set up last | A board step that fails, such as a token without project access or a board GitHub will not change, then leaves no ruleset or fork approval undone on a repository others can already see |
| The squash commit's title and message are sent together when either differs | GitHub checks them as a pair, so a message sent alone can be refused against the title the repository has |
| Rulesets and workflow variables are read across every page | One named `main`, or a variable already set, on a later page would otherwise be taken as missing and created or overwritten |
| The workflows' token is made read-only where it is not, as setup 001 says | A workflow that needs more asks for it in its own permissions; a write-capable default gives every workflow, a fork's included once approved, more than it needs |
| A failed read of the repository creates it only when GitHub says it is not there | Any other failure, such as a token refused, is a fault, and creating would hide it |
| A label whose creation GitHub refuses as already existing counts as existing | GitHub adds a new repository's default labels a moment after creating it, so a read just after creation can miss labels the create then meets |
| Fork approval is set only on a public repository, and read back after it is set; one GitHub has not kept is said, with running again in a minute | Anyone can fork a public repository; a private one has no such setting, and GitHub refuses it. Just after a repository is created, GitHub answers the change with success and drops it, and a rerun a minute later keeps it |
| A repository with no board gets one, named after the repository and linked; one with a board keeps it; one with several is left alone, said. A board created but not linked stops the run, naming the board and the command that links it | The statuses and view are set on the one board the skills use. Choosing among several is a person's decision. An unlinked board is invisible to a rerun, which would create a second one |
| Only a board the run created is made public, when the repository is, as the board's last change; an existing private board on a public repository is only reported on, and a refusal to make a new one public stops the run, saying why | An existing private board may hold items not meant for everyone, and its statuses say nothing of that. Board steps come last, so a refusal leaves nothing else undone, and a rerun reports the board instead of trying again |
| A board linked to the repository without a `Status` field is not seen, so a rerun links a new one | The skills read the board by that field; a board that has lost it is rare, and handling it is not worth its code |
| A board's statuses are replaced only while they are GitHub's `Todo`, `In Progress` and `Done`, and its view renamed `Board` and laid out as a board only while it has GitHub's one `View 1`. A part anyone has changed is only reported on: the statuses it lacks, a missing `Board` view | A changed part may be someone's choice, and replacing it would lose it. Each part is judged on its own, so a rerun finishes what a stopped run left |
| The statuses are replaced in one change that keeps the ids of those it has, its `Todo` becoming `Backlog` | A workflow pointing at an option keeps pointing at it, as setup 002 says, so `Item added to project` sets `Backlog` without being touched |
| The workflow variables are set to the person running it, for owner and collaborator both, where missing | Setup 001's value for someone working alone; a collaborator is named later with `gh variable set`, which the skill says |
| The ruleset requires no checks; the skill says to add them once they have reported | A required check that never reports blocks every merge, so it is added after the first pull request runs, as setup 005 and 007 say |
