---
name: open-issue
description: Open an issue for a feature, a chore or a bug, with its label, Issue Type and place on the board where the repository has them, naming what it skips. Use whenever work is being filed. Opening an issue agrees nothing and starts nothing.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/plugin/open-issue.ts" *)
---

# Opening an issue

The project's own rules are in its `CLAUDE.md`. Where they say more than
this skill, they hold.

## Writing it

1. **Its kind.** A feature adds something new, or new behaviour; a chore is
   setup, tooling, dependencies or documentation; a bug is something that
   does not do what it says. Use the project's own definitions where its
   `CLAUDE.md` gives them.
2. **Its body** comes from the matching template in `.github/ISSUE_TEMPLATE/`,
   with every section kept, written to a `.md` file; the command sends no
   other kind.
3. **Its title** follows the project's `CLAUDE.md`, under *Numbering* or
   wherever it names titles. Where it says nothing, a plain sentence saying
   what the work does, in words a reader of the board understands.
4. **Every acceptance criterion can be checked before the pull request
   opens**, since its boxes are ticked then. A criterion about the pull
   request's own review, its CI run, its merge or what happens afterwards
   cannot be: it goes in the pull request's *How to verify*, or, when it
   matters later, in a section of its own with no box.
5. **An open question** is written as one, so it is answered before anyone
   says go, never assumed.
6. **Read the title and the body** before creating it, and again after any
   edit. An issue is public: no secret, no real email address, no real
   person's personal details and nothing about a project's users. Examples
   use `example.com`.

## Opening it

1. **Its domain labels.** List the repository's labels with
   `gh label list`. Any label that is not a kind (`enhancement`, `chore`,
   `bug`) or one of GitHub's defaults names a part of the project: add each
   that the work touches.
2. **Run the command:**

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/plugin/open-issue.ts" <feature|chore|bug> "<title>" <body-file> [<label>...]
   ```

   It opens the issue with its kind's label (`enhancement`, `chore` or `bug`)
   and the domain labels, sets the Issue Type that pairs with the kind
   (Feature, Task or Bug), and waits for the board's auto-add to put it in
   `Backlog`. When nothing does, it puts it on the repository's one board in
   `Backlog` itself, and every card a board gave no status it puts in
   `Backlog`, on each board that has one. A label the repository lacks, an
   Issue Type its owner lacks or that GitHub will not show the token, and a
   board it cannot use (none, several and none chose the issue, no
   `Backlog`, or a token that cannot read projects) are left out, and it
   names each and why; any other failure to read them stops before the issue
   is opened. When anything fails once the issue exists, it says the issue
   was opened, with its link: finish that one, and never open it again.
   When the create itself fails, look at the repository's issues before
   trying again: GitHub may have opened it all the same.
3. **Say what it printed**: the issue's link, its type, where it is on the
   board, and anything it left out.

Opening an issue is not agreeing it. The work is agreed when a human says
**go** on it, once its open questions are answered, and started when a human
says so; the `start-work` skill takes it from there.
