---
name: start-work
description: Take an agreed issue from the board to a branch, once a human has said to start. Use when a human has agreed the work and authorised the start. Not for a fix on a Renovate pull request, which has no issue or card.
allowed-tools: Bash(node "${CLAUDE_PLUGIN_ROOT}/plugin/start-work.ts" *), Bash(gh api user --jq .login)
---

# Starting work

The project's own rules are in its `CLAUDE.md`. Where they say more than
this skill, they hold.

## Before starting

Nothing below happens until all three are true:

- **The work is agreed.** A human said **go** on the issue, or on its spec,
  once every open question on it was answered. What the discussion decided is
  in the issue: the issue is what is approved, not the chat.
- **The start is authorised.** A human moved the card to `Ready`, or told you
  to start, in any words. One message can do both: "sounds good, go ahead" is
  a go and a start.
- **Both came from a person with write access**, never a bot or a machine's
  account, as the shared rules say. Check once, on the repository the issue
  is on, never a fork of it: for a go or a start given in the chat, the
  account you run as, whose login `gh api user --jq .login` gives; for one
  written on GitHub, its author, by the login `gh api` gives, which keeps a
  bot's `[bot]` where `gh issue view` drops it. When you run as a machine's account, take
  no go or start from the chat at all: say so and stop. You post as your account, so
  your comments pass the check too: a go or a start is a human's own words,
  never your summary or quote of them. A card in `Ready` needs no check of
  who moved it, so a board lets no automation move a card there:

  ```bash
  gh api repos/<owner>/<repository>/collaborators/<login>/permission --jq '.permission + " " + .user.type'
  ```

  Anything but `write User`, `maintain User` or `admin User`, a failed check
  included, is no go and no start: say which answer you got, and stop.
  GitHub answers only an account with write access, so a session without it
  never starts.

Neither is engagement. A question about what comes next, permission to
reshape the work, silence, or your own summary saying it is agreed is not a
go and not a start. If either is missing, ask, in a sentence or two, and wait.

## Starting

1. **Quote the sentence** that agreed and started the work, in the same
   message as the step that acts on it, unless a human moved the card to
   `Ready` themselves. The quote is evidence, not a password: it has to read
   plainly as an instruction.
2. **Name the branch** as the project's `CLAUDE.md` says, under *Numbering*
   or wherever it names branches. Where it says nothing:
   `feature/N-short-name`, `chore/N-short-name` or `bug/N-short-name`, N the
   issue's number, the name a few words of its title.
3. **Run the command:**

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/plugin/start-work.ts" <issue> <branch>
   ```

   It moves the issue's card through `Ready` to `In Progress`, then creates
   the branch from the default branch as GitHub has it now. When the issue is
   on no board with `Ready` and `In Progress`, or the token cannot read
   projects, it makes the branch alone and says the board was skipped and
   why. It refuses, and changes nothing, when git takes
   no branch by that name, when the branch exists already, here or on
   `origin`, when tracked files have changes, when the default branch cannot
   be fetched, when the issue is on more than one such board, or when its
   card is already past `In Progress`. When a move or the branch fails, it puts the card back
   where it was. When it refuses, say what it said, and do not start by hand.
   After an interruption, run it again. When it then says the branch exists
   and the card is in `In Progress`, and this start made that branch in this
   work, switch to it with `git switch <branch>`. When you cannot tell, as
   in a new session, ask the human whether to switch, naming the branch and
   the issue. A branch you know you did not make for this issue is someone
   else's, and is not touched.

## Once started

- **Read why the code is as it is** before changing it: the decision records
  its comments name, then the project's decision records searched for its
  file and function names, then its history (`git log -L`, `git log -S`).
- **A bug starts with a test** that reproduces it and fails, before the fix.
- **A chore or a bug that turns out to need a design decision stops** and
  becomes a feature: say so, and agree it before going on.
- **Keep to the issue.** Anything else found on the way is a new issue, not
  part of this branch.
- When the work grows past the size the issue agreed, stop and ask.
