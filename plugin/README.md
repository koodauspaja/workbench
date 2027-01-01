# workbench, a Claude Code plugin

Skills that take a piece of work from an issue to a pull request a human can
merge, with Claude doing the steps in between and a human deciding the three
that matter: agreeing the work, starting it, and merging it; and one that sets
a new project up to work this way.

| Skill | What it does |
|---|---|
| `open-issue` | Opens an issue from your template, with the label and Issue Type of its kind (feature, chore or bug) and on your board in `Backlog`, where your repository has them (below) |
| `start-work` | Once a human has agreed and started the work, moves its card through `Ready` to `In Progress`, where you have a board, and makes its branch from the default branch |
| `self-review` | The author's pass over the diff, for the kinds of defect review keeps finding, before anyone else reads it |
| `open-pr` | Opens the pull request, takes it through the author's review and Sourcery's, and hands it to a human to merge; it never merges |
| `new-project` | Makes a new repository and sets it up in this way of working: settings, labels, a board with its statuses, the branch ruleset, the shared files as its first pull request, and the browser steps for Sourcery, SonarCloud and Renovate, each skippable |

Each procedure is a tested command the skill runs, so it is done the same way
every time. A single read of GitHub, such as the access check before a start,
the skill makes itself.

## Install

In Claude Code:

```text
/plugin marketplace add koodauspaja/workbench
/plugin install workbench@koodauspaja
```

Or pin a release in your project's `.claude/settings.json`, so everyone on the
project gets the same version:

```json
{
  "extraKnownMarketplaces": {
    "koodauspaja": {
      "source": { "source": "github", "repo": "koodauspaja/workbench", "ref": "workbench--v0.1.0" }
    }
  },
  "enabledPlugins": { "workbench@koodauspaja": true }
}
```

The commands need Node 26 or later and GitHub's CLI, `gh`, signed in.

## What it uses, when your repository has it

Nothing is configured. Each skill reads your repository on GitHub when it
runs, uses what it finds, and says what it skipped.

| When your repository has | The skills | Without it |
|---|---|---|
| A GitHub Projects board with a `Status` field: `Backlog`, `Ready`, `In Progress` | move the issue's card as the work goes | the board is skipped, and the skill says why: no board, several and none chosen, no such status, or a token that cannot read projects (`gh auth refresh -s project` grants it, or Projects access in a fine-grained token's settings) |
| The labels `enhancement`, `chore` and `bug` | label each issue by its kind | the issue opens without the label, and the skill names it |
| Issue Types Feature, Task and Bug (an organisation's) | type each issue by its kind | the issue opens without a type, and the skill says why |
| Sourcery reviewing pull requests: a `.sourcery.yaml` on the branch a pull request goes into, or Sourcery running on it | wait for its full review and every thread answered before handing off | the hand-off rests on the author's review and your checks |

The names above are fixed, matched whatever their case; a board, label or type
by another name is skipped like a missing one. Choosing other names waits
until a project asks for it.

Your own rules stay in your `CLAUDE.md`: how branches and issues are named,
what your checks are, and what the issue templates hold. The skills read them.
Kinds of defect your reviews keep finding go in `.claude/self-review.md`,
which `self-review` reads beside its own.
