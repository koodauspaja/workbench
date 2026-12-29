# 001 — GitHub repository

## Goal

A public repository on GitHub, with pushes checked for keys and Actions
limited to the people who work on it.

This project: organisation `koodauspaja`, repository `workbench`, public.

---

## Step 1 — Create the repository

Create an empty repository in your organisation, turn on its secret checks,
and only then push, so the first push is checked too.

**Starting from this repository:**

```bash
git clone https://github.com/koodauspaja/workbench.git
cd workbench
git remote rename origin source
gh repo create <your-org>/<your-repo> --public --source . --remote origin \
  --disable-wiki
```

**Starting from nothing**, which is how this one began: create the local
repository with this step's files, then the empty repository. Each later step
adds its own files in its own pull request.

```bash
git init -b main
git add README.md LICENSE .gitignore docs/
git commit -m "chore: initial repository setup"
gh repo create koodauspaja/workbench --public --source . --remote origin \
  --disable-wiki \
  --description "Shared Claude Code skills, check scripts and presets for koodauspaja's projects"
```

The wiki is off because the documents live in the repository.

## Step 2 — Turn on the secret checks

Repository → **Settings**, section **Secret Protection**: enable **Secret
scanning**, then **Push protection**. Both are free on a public repository. On
the Free plan, **Generic patterns** and **Validity checks** cannot be turned
on. Then push:

```bash
git push -u origin main
```

## Step 3 — Give your collaborators access

**Before inviting anyone to the organisation, decide its base permission
again.** A member gets the base permission on every repository the moment
they accept, and a repository's own access cannot lower it; `koodauspaja`'s is
admin only while its members are its maintainers
(`decisions/031-base-permission.md`).

Skip the rest of this step if you work alone, or if your organisation's base
permission already gives its current members access, as `koodauspaja`'s does.

1. Organisation → **People** → **Invite member**
2. Repository → **Settings** → **Collaborators and teams** → add them with
   **Write** access

## Step 4 — Name who may run the workflows

The workflows added in later steps run only for the actors named in two
repository variables, and for `renovate[bot]`, so that a public repository's
Actions minutes and secrets are not spent on strangers' pull requests.

Repository → **Settings** → **Secrets and variables** → **Actions** →
**Variables**:

| Name | Value |
|---|---|
| `OWNER_USERNAME` | your GitHub username |
| `COLLABORATOR_USERNAME` | your collaborator's, or your own again if you work alone |

## Step 5 — Require approval for workflows from forks

The repository is public, so anyone can open a pull request from a fork.

Repository → **Settings** → **Actions** → **General** → **Fork pull request
workflows from outside collaborators** → **Require approval for all outside
collaborators**. On the same page, **Workflow permissions** stays **Read
repository contents and packages permissions**, the default.

---

## Done when

- [ ] The repository exists in your organisation, public, with this one's contents
- [ ] `gh api repos/:owner/:repo --jq .security_and_analysis` shows
      `secret_scanning` and `secret_scanning_push_protection` `enabled`
- [ ] Collaborators, if any, have Write access
- [ ] `OWNER_USERNAME` and `COLLABORATOR_USERNAME` are set as repository variables
- [ ] Fork pull request workflows need approval, and workflows get read-only
      permissions by default

## Next

→ [002 — GitHub Project board](002-github-project-board.md)
