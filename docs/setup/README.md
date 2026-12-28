# Setup guides

Standing the infrastructure up **from zero**, for someone who has cloned the
repository into their own organisation. The code arrives with the clone; these
steps create what the code runs on: accounts, apps, secrets and rules.

- **Names such as `koodauspaja` and `workbench` are this project's own.**
  Substitute yours wherever a step shows them.

## The order

Follow the table from top to bottom; each document ends with a **Next**
pointer to the one below it. **The numbers are names, not the order**: other
documents cite them, so they stay as they are even when a step is inserted
between two others.

| Step | File | What it does |
|---|---|---|
| 1 | [001-github-repo-setup.md](001-github-repo-setup.md) | The public repository, its secret checks, and who may run its workflows |
| 2 | [002-github-project-board.md](002-github-project-board.md) | The public project board, its columns and workflows, and the kind and part labels |
| 3 | [003-templates-and-agent-rules.md](003-templates-and-agent-rules.md) | The issue and pull request templates, `CLAUDE.md`, and the description of what exists |
| 4 | [004-sourcery-setup.md](004-sourcery-setup.md) | Sourcery's review of every pull request into `main` that is not a draft, against the organisation's shared rules and this repository's own, within its plan's limits |
| 5 | [005-branch-protection.md](005-branch-protection.md) | The ruleset on `main`, and how pull requests are merged |
| 6 | [006-project-init.md](006-project-init.md) | Node, npm and the tooling, on the shared presets, and `npm run verify` |
| 7 | [007-ci-and-sonarcloud.md](007-ci-and-sonarcloud.md) | CI running `npm run verify`, SonarCloud's analysis, and the checks a merge requires |
| 8 | [008-renovate.md](008-renovate.md) | Renovate's weekly updates, on the shared preset |
| 9 | [009-releases.md](009-releases.md) | Releasing each part with its own version, and how a project installs it |
| 10 | [010-plugin.md](010-plugin.md) | The Claude Code plugin, its skills and their commands, and how a project takes it |

## Keeping these true

A step changes when a new developer would meet something it does not cover.
