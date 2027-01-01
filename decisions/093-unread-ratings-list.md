# 093 — Ratings not read list no commit, and the skill rates only what is listed

Issue #93. When the verdict could not read the ratings, it still listed every
commit as not rated, and `open-pr` rated each commit since the full review on
every round. The skill's text also said more than the verdict does, in four
places. Miikka agreed it on 2027-01-01: "go ahead with #93". This record adds
to `decisions/068-risk-rated-commits.md`, which stays as it was.

## Decisions

| Decision | Why |
|---|---|
| When the ratings were not read, the verdict gives its reason and lists no commit | A commit listed as not rated asks for a rating, and a rating changes nothing until the ratings can be read |
| `open-pr` rates only the commits the verdict lists as `not rated`, reading the verdict first and again after rating | The verdict is what knows which commits have a rating; rating from memory posts them again |
| The skill names workflows, not CI, among the files a rating never decides over; a check or a CI script kept where a rating decides is rated high, since a low rating would let it through | The verdict tells files apart by name and folder, and a CI script is TypeScript like any other; record 068 already accepts that the rating table and the person merging guard such code |
| The skill's documentation is the verdict's: never in a test folder, or in a skill's, a command's, an agent's, an output style's or a hook's folder | The skill said a test folder's Markdown was documentation, where the verdict needs a full review |
| The skill says a commit is low when every line naming it is its exact low rating, so a repeat stays low | What the verdict does, as record 068 states it; the skill had said no other line may name it |
