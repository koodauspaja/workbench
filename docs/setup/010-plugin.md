# Setup 010: The plugin

## Goal

Projects take the skills every project shares, and the commands those skills
run, from one Claude Code plugin, `workbench` in the marketplace `koodauspaja`,
pinned by its release tag. A project configures nothing: its own rules stay in
its `CLAUDE.md`, and the skills read its board, labels and Issue Types from
GitHub when they run.

| Skill | What it does | The command it runs |
|---|---|---|
| `start-work` | Takes an agreed issue from the board to a branch, once a human has started it | `plugin/start-work.ts` |
| `open-issue` | Opens an issue with its label, Issue Type and place on the board | `plugin/open-issue.ts` |
| `self-review` | The author's pass over the diff, for the classes of defect review keeps finding | none |
| `open-pr` | Takes a branch to a pull request a human can merge, through its reviews | `plugin/sourcery.ts` |
| `new-project` | Sets a new project's repository, board, labels and rules up on GitHub, opens its first pull request with the shared files, and walks the steps only a browser can do | `plugin/new-project.ts` |

## Step 1 — The marketplace and the plugin

Both manifests are in `.claude-plugin/` at the repository's root:

- `marketplace.json` names the marketplace `koodauspaja` and its one plugin,
  `workbench`, whose source is `./`, the whole repository. Claude Code copies
  only a plugin's own folder into a project's plugin cache, so a plugin whose
  folder is `plugin/` could not reach `shared/`, which its commands import; the
  repository is small enough to copy whole.
- `plugin.json` names the plugin, its version, and `./plugin/skills` as where
  its skills are.

Each skill runs its command as `node "${CLAUDE_PLUGIN_ROOT}/plugin/<command>.ts"`,
which Claude Code fills in with the plugin's folder, and lists it in its
`allowed-tools`, so running it asks no permission.

## Step 2 — Its release

The plugin is the fourth part in `release-parts.json`: its manifest is
`.claude-plugin/plugin.json`, its paths `plugin/`, the shared files its
commands reach, and `.claude-plugin/`, its tests left out. It starts at the
placeholder `0.0.0`, so the first release pull request after it changes
raises it to 0.1.0, and the
release tags it `workbench--v0.1.0` with its GitHub release. Nothing goes to
npm: a project's Claude Code fetches the plugin from the tag.

## Step 3 — A project takes it

The project's `.claude/settings.json` names the marketplace at a release tag
and enables the plugin; the shared Renovate preset proposes the next tag:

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

The commands need Node 26 or later, which runs them from their TypeScript,
and GitHub's CLI signed in. A repository without a board, the kinds' labels,
Issue Types or Sourcery gets the rest of each skill, told what was skipped;
`plugin/README.md` describes the plugin for a developer outside the
organisation. A project whose reviews have found classes of
defect of its own writes them in `.claude/self-review.md`, which `self-review`
reads beside its general ones.

## Step 4 — Check it

In the project, after trusting the folder, `/plugin` lists `workbench` from
`koodauspaja` as enabled, at the tag's version, and its skills are
offered by name. Asked to start an issue with no number, Claude runs
`start-work.ts` with no permission prompt, and it prints its usage.

---

## Done when

- [ ] `.claude-plugin/marketplace.json` and `.claude-plugin/plugin.json` are on
      `main`, and the plugin is the fourth part in `release-parts.json`
- [ ] `workbench--v0.1.0` is tagged, with its GitHub release
- [ ] A project with the settings above lists the plugin and its skills,
      and a skill's command runs with no permission prompt

## Next

This is the last setup step. New projects start from what these steps built.
