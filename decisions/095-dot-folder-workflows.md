# 095 — A workflow needs a full review for its dot-folder, not its name

Issue #95. `decisions/093-unread-ratings-list.md` had `open-pr` name
"workflows" among the files a rating never decides over, but the verdict
tells files apart by folder and name, not by what they do. Miikka agreed it on
2027-01-01: "go ahead with #95". Record 093 stays as it was.

## Decisions

| Decision | Why |
|---|---|
| `open-pr` and the verdict's comment say a file in a dot-folder, such as a GitHub workflow under `.github/`, needs a full review; a script in a plain folder, one that holds no instructions as `skills/` or `commands/` do, is source, whatever the folder is called, `workflows/` included | What the verdict does: a dot-folder's file and an instruction folder's are never ratable, and any other folder's name says nothing of what its files do. Such a script that decides what may merge is rated high, as the skill already says of a check or a CI script |
