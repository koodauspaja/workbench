---
name: new-project
description: Start a new project on GitHub in koodauspaja's way of working, its repository, board, labels and rules set up, and the steps only a browser can do walked one by one. Use when a person wants a new repository set up this way. Not for application code.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/plugin/new-project.ts" *), Bash(gh auth status)
---

# Starting a new project

This sets up the way of working, not an application: the repository, its
settings and rules, the board, the labels, and the accounts the checks need.
Workbench's setup steps describe each part and why
(<https://github.com/koodauspaja/workbench/tree/main/docs/setup>); this
skill does them in order.

## Before anything is made

1. **Ask for the repository's name and visibility**, as `owner/name` and
   public or private, and make nothing until the person has given both.
   Creating a repository is seen by others. Public is what koodauspaja's
   projects are: SonarCloud and GitHub's secret scanning and rulesets are
   free on a public repository, and some are not on a private one.
2. **Check GitHub's CLI**: `gh auth status` lists the scopes; the command
   needs `repo`, `project` and `workflow`, the last to write the workflow
   files. When one is missing, stop and ask the person to run
   `gh auth refresh -s repo,project,workflow` themselves, since it opens a
   browser.

## The command

```bash
node "${CLAUDE_PLUGIN_ROOT}/plugin/new-project.ts" <owner/name> <public|private>
```

It creates the repository when there is none, with a README so it has a
default branch, and then sets each part, reading it first and changing only
what differs: the merge settings and the wiki, secret scanning with push
protection, the labels `enhancement`, `chore` and `bug`, a board linked to
the repository with the statuses `Backlog`, `Ready`, `In Progress`,
`In Review` and `Done` and a board view, the `main` ruleset, the workflow
variables naming the person running it, and approval for workflows from
forks on a public repository, and a read-only token for workflows. It says, for each, what it did or that it was
so already. A board someone has changed is left as it is, with what it
lacks said; offer to add that in the board's settings. What the plan does not offer, such as rulesets on a free private
repository, it says and goes on; any other failure stops it, saying why. Run
it again after fixing the cause: nothing set already is set again. When a
line says to run it again in a minute, wait that minute and run it again.

Last, it opens the issue `Set up the way of working` and the repository's
first pull request, adding the shared files the default branch lacks: the
issue and pull request templates, a `CLAUDE.md` that pulls in the rules every
project shares, Sourcery's settings, `package.json` with `npm run verify` and
its lockfile, the Biome, TypeScript, Vitest, Renovate and SonarCloud settings,
and the two workflows that call workbench's CI. A file the repository has is
never touched. Run again while that pull request is open, it says so.

Say what it printed, part by part.

## The steps only a browser can do

Take them one at a time. Give each step's clicks exactly, wait for the
person to say it is done, or to say **skip**; a skipped step is noted, and
nothing works around it.

1. **The board's workflows**: the project → **⋯** → **Workflows**. Turn on
   **Auto-add to project** for the repository with the filter `is:issue`;
   check that **Item added to project** sets `Backlog`, **Pull request linked
   to issue** sets `In Review`, and **Item closed** and **Pull request
   merged** set `Done`.
2. **Issue Types**: the organisation → **Settings** → **Issue types**:
   `Feature`, `Task` and `Bug` are enabled. A person's repository has none;
   skip it there.
3. **Sourcery**: <https://sourcery.ai> → **Sign in with GitHub** → **Add a
   repository** → this one. Its review then runs on every pull request, with
   the organisation's review rules.
4. **SonarCloud**: <https://sonarcloud.io> → **✚** → **Analyze new project**
   → this repository → **Set up**; new code by **Number of days**, `30`;
   analysis **With GitHub Actions**, copying the token it shows; then
   **Administration** → **Analysis Method** → **Automatic Analysis** off.
   Store the token, which `gh` reads from a prompt:
   `gh secret set SONAR_TOKEN --repo <owner/name>`. Then run the files' pull
   request's checks again: its `CI / SonarCloud scan` needs the token.
5. **Renovate**: once the files' pull request has merged, which puts
   `renovate.json` on `main`, where Renovate reads it: <https://github.com/apps/renovate> →
   **Configure** (or **Install**) → the owner → **Repository access** → **Only
   select repositories** → add this one → **Save**.
6. **The collaborator**: when someone works on it beside the person running
   this, invite them with write access, as setup 001 says (the repository →
   **Settings** → **Collaborators** → **Add people**), then
   `gh variable set COLLABORATOR_USERNAME --repo <owner/name> --body <their username>`.

## Once the first pull request has run its checks

The ruleset requires no checks until they have reported, since a required
check that never reports blocks every merge. After the files' pull request
has run `CI / Lint, types and unit tests`, `CI / SonarCloud scan`,
`Pull request text / Commit messages`, `Pull request text / Issue checkboxes`
and Sourcery's review, add them as required, as workbench's setup 007, Step 5,
shows. The person merges that pull request once they pass; never merge it for
them unless they say to.

## At the end

List what was set up, and every step that was skipped, so the person knows
what is missing.
