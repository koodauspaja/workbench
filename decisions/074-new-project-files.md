# 074 — The new-project wizard writes a new project's shared files

Issue #74, the second part of #30. Miikka agreed it on 2026-12-30, answering
its questions: a new project is TypeScript on Node ("most likely yes - for us
- so we can build this for such"), its `CLAUDE.md` pulls in the shared rules
("pull them in", #80), its CI calls workbench's ("call workbench's workflow",
#81), the first pull request has an issue of its own ("open the issue"), then
"size agreed" and "go ahead with #74".

## Decisions

| Decision | Why |
|---|---|
| The command's last step writes the shared files the default branch lacks as one commit on a branch, through GitHub's API, and opens the pull request; a file the repository has is never written | Nothing is cloned, and the repository's first change goes through a pull request like every other. A file a person already wrote is theirs |
| It opens the issue `Set up the way of working`, labelled `chore` and typed `Task` where the repository has types, and finds it again by its title on a rerun; while its pull request is open, the run says so | The first change follows the rule that every change has an issue. A rerun while the pull request waits must not open another |
| The setup issue is found again by listing the open `chore` issues, not by search; a setup branch a stopped run left without a pull request is moved to the new commit | Search lags behind an issue opened moments ago, so a quick rerun would open a second. The branch is the wizard's own, and a rerun must not stop on it |
| An existing repository with no commit is refused, saying to add one | Its files have no branch to branch from, and GitHub's own answer, a 409, does not say what to do |
| The new project's Renovate settings hold `@types/node` below the Node line after the one `.nvmrc` names, as workbench's do | A new Node major's types would otherwise arrive while `.nvmrc` and CI stay on the line before |
| The issue has no boxes | The issue-boxes check then passes on it as it is, with nothing ticked before it is verified |
| The chore template, the issue templates' settings, the pull request template, Sourcery's settings, `.gitignore`, `.nvmrc` and `.npmrc` are workbench's own files, copied; the rest are templates, the feature and bug templates among them, worded for a project rather than for workbench's skills, checks and presets in the skill's `templates/` folder, `<path>.tmpl`, with `{{key}}` filled in | Workbench's own files are what every project shares, so copying them keeps one version. The `.tmpl` suffix keeps workbench's own tools from reading a template as its configuration, and the skill's folder is the wizard's |
| `package.json` is made from workbench's own: its engines, npm, tools and their versions, and the presets and checks at the versions released with the plugin; the lockfile is npm's, made by npm running in a folder of its own, with no install script; the shared npm runner takes that folder as its working one | A new project starts on what workbench runs today, and Renovate moves it from there. CI's `npm ci` needs a lockfile, and only npm makes a true one |
| The workflows call the shared CI at the commit its release tag names, with the tag beside it, reading the version from the plugin's `ci/ci.json` | As every action is pinned, and as `ci/README.md` shows; the plugin and the CI are released together, so the version is the one released with it |
| The token needs `workflow` as well as `repo` and `project`, the skill says so, and the command names it when GitHub refuses the workflow files | GitHub writes nothing under `.github/workflows/` for a token without it, and answers 404, as if the repository were not there |
| The workflows run on the repository's default branch, read from GitHub, and the package's name is the repository's, lower case and without a leading dot or underscore | A repository whose default branch has another name still gets its checks on the first pull request; npm refuses a name it cannot publish or install |
| A test formats every generated JSON and TypeScript file with Biome and expects it unchanged | The project's own lint is Biome's check, so a template Biome would reformat fails the first pull request, as one did on the first real run |
| The templates' Vitest passes with no tests, and covers `src/` | A project with no code yet passes its own `npm run verify`, as the issue asks, and its first code is held at 100% |
