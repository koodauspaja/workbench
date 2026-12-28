# 053 — A project takes the shared skills from workbench's plugin

Issue #53. Miikka agreed the first set of skills, "first set agreed, next
question", and the size on 2026-12-28: "size agreed, go ahead with #53". It is the
first feature `decisions/025-releases.md` waited for to bring the plugin's
marketplace and manifest. Setup 009 placed the manifest at
`plugin/.claude-plugin/plugin.json`; it is `.claude-plugin/plugin.json`, at
the repository's root.

## Decisions

| Decision | Why |
|---|---|
| The first skills are `start-work`, `open-issue`, `self-review` and `open-pr`; writing a spec, releasing, and the per-kind workflows come later, each in its own issue | They are the steps every piece of work in every project takes, and where the projects' copies had drifted furthest. The rest differ more between projects and need their own design |
| The plugin's folder is the repository's root: the marketplace's source is `./`, and the manifests are in `.claude-plugin/` | Claude Code copies only a plugin's own folder into a project's cache, and refuses a link out of it, so a plugin rooted at `plugin/` could not reach `shared/`. The repository is small, so copying all of it costs nothing, and the code that runs programs stays one copy |
| The plugin's commands live in `plugin/`, run from their TypeScript by Node, and import `shared/`; `programs.ts` moves from `release/` to `shared/` | Both the release tool and the plugin run `gh` and `git` the same way. Node 26 runs TypeScript directly, so the plugin needs no build and the tag holds exactly what runs |
| Each skill names its commands in `allowed-tools` as `node "${CLAUDE_PLUGIN_ROOT}/plugin/<command>.ts"` | The commands are workbench's own, pinned by tag; asking permission for each would teach the developer to approve without reading |
| Procedures are commands, tested; the skills say when to run them and what to do with what they print | A procedure written as shell in a skill is run differently each time and tested never. The skills hold judgement, which a command cannot |
| Nothing to configure: a project's rules stay in its `CLAUDE.md`, the board, labels and Issue Types are read from GitHub when a command runs, and a project's own classes of defect go in an optional `.claude/self-review.md` | A setting is a second copy of something GitHub or `CLAUDE.md` already says, and drifts from it. Read at run time, a renamed column or a new board needs no release |
| `start-work` moves the card on the one board with `Ready` and `In Progress`, through `Ready` when it is still in `Backlog`; before moving anything, it refuses a card past `In Progress`, a branch name git refuses, a branch that exists, and changes to tracked files, and fetches the default branch | The card passes through `Ready` either way, as the workflow says. Checking and fetching before the move leaves the board as it was when the branch cannot be made. Changes to tracked files would come along onto the new branch, as work nobody agreed |
| `open-issue` sets the Issue Type paired with the kind's label right after creating the issue, then waits for the board's own workflow to add it, and adds it itself only when the repository has exactly one board; a card with no status goes to `Backlog`, and a failure once the issue exists says it was opened | `gh issue create` cannot set the type. A board's workflow adds the issue a moment later; adding it first would leave two cards. With several boards, choosing one is a guess. An error that read as nothing opened would have the issue opened twice |
| `open-pr` reads Sourcery's verdict with a command: enough to hand off is a full review of the head, or no new review with a successful check, or a quick check after the last full review when every changed file is Markdown outside the tests, and in every case no thread of Sourcery's left unanswered; it refuses to judge threads it could not read whole | A green check is not a review, and a quick check says nothing about code. Where the projects differed, the stricter rule is kept: the quick check counts for documentation alone. A thread not read is never counted as answered |
| Where the projects' copies differed, the stricter rule is kept: a deeper `code-review` for a feature, a new full review after a rebase, at most three review rounds before asking, acceptance criteria checkable before the pull request opens, and a privacy read of the issue's and the pull request's text | Each was added after something slipped through in a project that lacked it |
| `self-review` carries the general classes of defect, not any project's | A project's own classes name its code; the general ones are what review kept finding everywhere |
