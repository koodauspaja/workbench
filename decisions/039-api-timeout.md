# 039 — An API read that never answers fails

Chore #39, from Sourcery's review of #33's pull request, filed on Miikka's word
("file the chore"). Neither app limits its API reads: footy-trends gives its
git and process calls 15 seconds and its database 60, and its `fetch` calls
wait, as workbench's did. In CI a job's `timeout-minutes` ended a stalled read
after minutes, with nothing said; run by hand, or from the published package in
a job with no limit, it waited for ever.

## Decisions

| Decision | Why |
|---|---|
| Each read waits at most 30 seconds for its answer, body included, then fails, naming the service and the request: "GitHub did not answer /repos/… within 30 seconds" | Miikka: "30 seconds". An answer takes well under a second, so 30 seconds fails a stalled read within a minute or two of runs while letting a slow moment through. The limit covers the body as well as the headers, since an answer can stall halfway |
| One shared reader in `checks/lib/http.ts`, which the GitHub and SonarCloud readers both call | They differed only in the address and headers; a check that reads an API later gets the limit without writing it again |
| A request that times out is not retried | A retry would hide an API that is failing, and double the wait before the check says so |
| Released as `0.1.2` of `@koodauspaja/checks` | A patch: the checks' verdicts are unchanged, and a read that used to hang now fails |
