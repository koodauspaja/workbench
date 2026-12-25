# 019 — The strict Sonar gate: nothing in SonarCloud

Issue #19, the checks package's first feature. Adds to
`decisions/016-ci-and-sonarcloud.md`, which kept SonarCloud's built-in gate
until this. Miikka chose the first two decisions on 2026-12-24. Both apps'
gates were read in full: footy-trends' `scripts/checks/sonar-gate*.ts` (about
440 lines, `decisions/935-sonar-gate.md` there) and treenivihko's
`scripts/sonar-gate.ts` and `sonar-plan.ts` (about 150).

## Decisions

| Decision | Why |
|---|---|
| Built and run in workbench only; publishing the checks package is #33 | Miikka: "workbench only, release in its own issue". Node refuses to run TypeScript from `node_modules`, so publishing needs a build to JavaScript, which is decided once, for every check, when an app is ready to use one |
| The size: the gate as a plan and steps, a small shared base, tests at 100%, one step in the SonarCloud job, roughly 300–400 lines of code | Miikka: "size agreed". It came to 284 lines of code besides comments |
| A pull request fails on any issue, security hotspot or duplicated line SonarCloud holds for it, those waived in SonarCloud's interface included, and the gate names each | Footy-trends' rule. Treenivihko reads the measures, which leave waived findings out, so a click in SonarCloud's interface passed its gate with the reason nowhere in the repository; here a waiver lives in `sonar-project.properties`, with its reason |
| A push to `main` fails while `main` holds any of them, judged at the commit just analysed | Treenivihko checks `main` on every push, so a rule SonarCloud adds later, finding old lines, fails the next push; footy-trends checks `main` only before a release, which workbench does not have in that form. The commit is footy-trends': the analysed commit is read before and after the findings, so a newer analysis's findings are never judged as this one's. When the latest analysis is of another commit, the gate fails naming both and gives the git command, with full commit ids, that tells which came first, and what each exit means: 0, a later push's gate judges `main` and this run can be left; 1, it is rerun; anything else, git could not tell, so the reader fetches again rather than reruns. Asking git itself was tried and dropped: the gate would run a command found through `PATH` with a value from SonarCloud, which SonarCloud flagged twice (S4036, S6350), and a commit pushed after the checkout is unknown to it anyway. The analysed commit is still checked to be a full commit id A message offering both left the reader to guess, and rerunning the older push's job rolls SonarCloud's view of `main` back |
| Anything unreadable fails: an answer that is not a success, a list without its total, a count missing where SonarCloud should send one | Both apps fail on an unread answer; footy-trends also tells a duplication count SonarCloud leaves out, for a pull request that changed no analysed line, from a missing one, by a readable `new_violations` beside it |
| The gate runs without `SONAR_TOKEN`, from source, installing nothing | Footy-trends passes no token, the project being public; treenivihko installs nothing in the job that holds the token. Here the step runs the pull request's code, so it gets neither a token nor installed packages |
| A shared base in `checks/lib/`: how a check writes and concludes, how it runs only when started as a command, and reading `sonar-project.properties` | Footy-trends keeps these as shared helpers its checks reuse; the later checks here (#20, #21) need the same. Its property reader takes the first matching line as written; this one also allows spaces around `=` and skips `#` and `!` comment lines |
| A finding count is the larger of SonarCloud's total and the rows it sent; up to 500 of each kind are listed, and the rest counted | Footy-trends', so a total that disagrees with its rows cannot pass the findings it lists |
| Both CI jobs check out without leaving the workflow's token in git's configuration (`persist-credentials: false`) | Both run the pull request's code, which could read a token stored there; neither job pushes or fetches after the checkout. Sourcery raised it for the gate's step |
| Hotspots are read in `TO_REVIEW` and `REVIEWED`, the only two statuses SonarCloud's API takes | Asking for `IN_REVIEW` is refused: "must be one of: [TO_REVIEW, REVIEWED]" |
