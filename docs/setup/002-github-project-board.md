# 002 — GitHub Project board

## Goal

A public organisation project board that every issue lands on by itself and
moves across as the work goes from an idea to a merge.

This project: organisation `koodauspaja`, project `Workbench` (number `4`),
linked to the repository `workbench`. It has a board of its own rather than a
place on one of the projects it serves, so their cards and its cards stay
apart.

---

## Step 1 — Create the project, link it and make it public

Your `gh` token needs the `project` scope; `gh auth status` lists the scopes,
and `gh auth refresh -s project` adds it.

```bash
gh project create --owner <your-org> --title Workbench
gh project link <number> --owner <your-org> --repo <your-org>/<your-repo>
gh project edit <number> --owner <your-org> --visibility PUBLIC \
  --description "Work on <your-org>'s shared skills, checks and presets"
```

`create` prints the project's URL, which ends in its number. A new project is
private; this one is public because the repository and its issues are, so a
private board would hide nothing and only make it harder to link to.

## Step 2 — Set the columns

The columns are the options of the project's `Status` field. A new project
has `Todo`, `In Progress` and `Done`; rename and add until it has these five,
in this order:

| Column | Means | Who moves a card into it |
|---|---|---|
| `Backlog` | An idea, or work not yet agreed | Arrives here on its own (Step 4) |
| `Ready` | The work is agreed and a human has authorised the start | **A human**, or Claude Code when a human has said to start |
| `In Progress` | Being implemented on a branch | Claude Code, when it starts |
| `In Review` | Pull request open, being reviewed | Claude Code, when it opens the pull request, and GitHub when the pull request names the issue (Step 4) |
| `Done` | Merged to `main`, or closed without a merge; an issue closed without one is closed with a comment saying why | GitHub, when the issue closes or its pull request merges (Step 4) |

**The names are exact, capitals included.** Tooling finds a column by its
name, so `In progress` is not `In Progress`.

`Ready` is the column the process turns on. A card there means a human has
agreed the work should begin; nothing is built before it gets there.

Find the field's id and the ids of the three options it starts with:

```bash
gh project field-list <number> --owner <your-org> --format json \
  | jq '.fields[] | select(.name == "Status")'
```

Then replace the options in one call. Passing the old ids renames those
options instead of deleting them, so the workflows that already point at them
in Step 4 keep pointing at the right column:

```bash
gh api graphql -f query='mutation { updateProjectV2Field(input: {
  fieldId: "<status-field-id>",
  singleSelectOptions: [
    {id: "<todo-id>", name: "Backlog", color: GRAY, description: "Ideas and work not yet agreed"},
    {name: "Ready", color: BLUE, description: "Agreed, and a human has authorised the start"},
    {id: "<in-progress-id>", name: "In Progress", color: YELLOW, description: "Being implemented on a branch"},
    {name: "In Review", color: PURPLE, description: "Pull request open, under review"},
    {id: "<done-id>", name: "Done", color: GREEN, description: "Merged to main, or closed without a merge"}
  ] }) { projectV2Field { ... on ProjectV2SingleSelectField { options { id name } } } } }'
```

Project → **Settings** → **Status** does the same by hand.

**A card is moved by its column's option id: read the ids, never remember
them.** This prints them:

```bash
gh project field-list <number> --owner <your-org> --format json \
  | jq '.fields[] | select(.name == "Status") | .options'
```

```bash
gh api graphql -f query='mutation { updateProjectV2ItemFieldValue(input: {
  projectId: "<project-id>", itemId: "<card-id>", fieldId: "<status-field-id>",
  value: { singleSelectOptionId: "<option-id>" } }) { projectV2Item {
    fieldValueByName(name: "Status") { ... on ProjectV2ItemFieldSingleSelectValue { name } } } } }'
```

A wrong option id fails with `The single select option Id does not belong to
the field`, and the card stays where it was. `gh` exits 1 and prints the error
on its output too, even with its errors hidden and one field picked from the
answer; but whatever loses its exit code carries on as if the card had moved:
a chain joined by `;`, an `|| true`, or a pipe into `jq` without
`set -o pipefail`, which prints `null` and succeeds. Check the exit code, and
that the column the answer names is the one meant: another column's id is
accepted just as well.

## Step 3 — Show it as a board

A new project opens as a table named `View 1`. Rename it `Board` and give it
the board layout, whose columns come from `Status`:

```bash
gh api graphql -f query='{ organization(login: "<your-org>") {
  projectV2(number: <number>) { views(first: 5) { nodes { id name layout } } } } }'
```

```bash
gh api graphql -f query='mutation { updateProjectV2View(input: {
  viewId: "<view-id>", name: "Board", layout: BOARD_LAYOUT
  }) { projectV2View { name layout } } }'
```

In the browser: the view's tab → **⌄** → **Layout: Board**, then rename it.

## Step 4 — Set the workflows

Project → **⋯** → **Workflows**. The API lists these but cannot create or
change them, so this step is done in the browser.

| Workflow | Setting |
|---|---|
| **Auto-add to project** | Repository `<your-repo>`, filter `is:issue`, **enabled**. Every new issue lands on the board without anybody adding it |
| **Item added to project** | Sets `Status` to `Backlog` |
| **Pull request linked to issue** | Sets `Status` to `In Review` |
| **Item closed** | Sets `Status` to `Done` |
| **Pull request merged** | Sets `Status` to `Done` |

No workflow moves a card back when its pull request is closed without a merge
and the issue stays open: move it by hand, to `In Progress` if the work goes on,
or to `Backlog`.

`Auto-add to project` is the one that needs creating; the others exist on a
new project and need only their target status checked. Renaming `Todo` to
`Backlog` in Step 2 kept its id, so `Item added to project` already points at
`Backlog`.

Two more are on by default and stay on: **Auto-close issue** closes an issue
whose card is moved to `Done`, and **Auto-add sub-issues to project** adds an
issue's sub-issues with it.

## Step 5 — Labels and Issue Types

Every issue carries a label for **what kind of work it is**, paired with an
Issue Type:

| Label | Issue Type | For |
|---|---|---|
| `enhancement` | Feature | A new skill, check or preset |
| `chore` | Task | Setup, tooling, dependencies and other non-feature work |
| `bug` | Bug | Something that does not work as it says it does |

`enhancement` and `bug` exist on a new repository. Create `chore`:

```bash
gh label create chore --repo <your-org>/<your-repo> --color c5def5 \
  --description "Setup, tooling, dependencies and other non-feature work"
```

The Issue Types are the organisation's: Organisation → **Settings** → **Issue
types**. `Feature`, `Task` and `Bug` exist by default; confirm they are
enabled. `gh issue create` cannot set the type, so it is set right after, to the type
that pairs with the issue's kind label (`enhancement` → `Feature`, `chore` →
`Task`, `bug` → `Bug`):

```bash
gh issue create --label chore ...
gh api -X PATCH repos/<your-org>/<your-repo>/issues/<issue> -f type=Task
```

An issue also carries a label for **the part it touches**, when it touches
one. The parts are the repository's three top-level folders, so the labels
exist from the start and share one colour:

| Label | Part |
|---|---|
| `plugin` | Claude Code skills and hooks in `plugin/` |
| `checks` | The check scripts package in `checks/` |
| `presets` | Renovate, Biome, tsconfig and CI presets in `presets/` |

```bash
gh label create plugin --repo <your-org>/<your-repo> --color 1d76db \
  --description "Part: Claude Code skills and hooks in plugin/"
gh label create checks --repo <your-org>/<your-repo> --color 1d76db \
  --description "Part: the check scripts package in checks/"
gh label create presets --repo <your-org>/<your-repo> --color 1d76db \
  --description "Part: Renovate, Biome, tsconfig and CI presets in presets/"
```

A setup step touches no part, so it carries only `chore`.

**Spell labels from these tables.** `gh issue edit --add-label` refuses a label
that does not exist (`'chroe' not found`, exit 1), but GitHub's REST API,
`POST repos/<your-org>/<your-repo>/issues/<issue>/labels`, creates it without a
word, grey and with no description, and adds it to the issue. A new label is
made on purpose, with its colour and what it covers:

```bash
gh label create <name> --repo <your-org>/<your-repo> --color <rrggbb> \
  --description "<what it covers>"
```

---

## Done when

- [ ] `gh project view <number> --owner <your-org> --format json --jq .public`
      prints `true`, and the project is linked to the repository
- [ ] `Status` has `Backlog`, `Ready`, `In Progress`, `In Review` and `Done`, in that order
- [ ] The view is named `Board` and its layout is `BOARD_LAYOUT`
- [ ] A new issue appears on the board in `Backlog` by itself
- [ ] `chore`, `plugin`, `checks` and `presets` exist, and the three Issue Types are enabled

## Next

→ [003 — Templates and working agreements](003-templates-and-agent-rules.md)
