# 016 — CI and SonarCloud: one workflow, the built-in gate for now

Setup 007, issue #16. Miikka chose the first three decisions on 2026-12-24;
the rest take the stricter of footy-trends' setups 008 and 013 and
treenivihko's setup 007, with their workflows and `sonar-project.properties`.

## Decisions

| Decision | Why |
|---|---|
| SonarCloud's built-in gate for now; a strict gate, failing on any finding, is the checks package's first feature | Miikka: "built-in gate now, strict gate in checks package". Both apps wrote their own strict gate, treenivihko's about 150 lines and footy-trends' about 440, and they have drifted apart: footy-trends also counts findings waived in SonarCloud's interface, treenivihko also fails `main` on any open finding. Merging them is a feature of its own, and a copy of one would carry its blind spots. Until then workbench's gate is looser than either app's, which costs little while it has almost no code |
| `Sourcery review` is a required check, beside CI's two | Miikka: "yes, require Sourcery review". Both apps require it. A silent Sourcery then blocks the merge; `@sourcery-ai review` has started a review that did not come by itself (#14). A skipped review still satisfies the requirement, so reading the review stays the rule |
| New code is the last 30 days | Miikka: "30 days for now". Footy-trends counts from its latest release tag; workbench is to release each part with a version of its own, SonarCloud holds one, and no release exists yet. The distribution step revisits it. It decides only `main`'s view; a pull request is judged on its own changes |
| A stored `SONAR_TOKEN`, not SonarCloud's secretless analysis | Miikka: "let's have secret". Secretless analysis, offered on the project's setup page, swaps the stored token for a 30-minute one obtained through GitHub's OIDC, but it is switched on for the whole SonarCloud organisation, needs one more action, and neither app has run it; SonarCloud's documentation shows it with the previous scan action and does not say how it treats `sonar.qualitygate.wait`. Both apps use the stored token |
| One workflow, with the scan reusing the first job's coverage | Treenivihko's shape. Footy-trends' separate workflow installs every dependency and runs the tests again beside `SONAR_TOKEN`; here the scan job installs nothing, so no package's code runs where the token is |
| The first job runs `npm run verify`, the shuffled run included | The same command as before every push, so CI cannot drift from it. Footy-trends runs the shuffled run in CI; treenivihko's CI leaves it out |
| CI installs the exact npm in `packageManager`, read from `package.json` | npm does not read `packageManager` itself (`decisions/011-project-init.md`), so CI is where the recorded version is guaranteed. Reading it from `package.json` keeps one copy of the version, where treenivihko writes it into the workflow |
| Each job's first step fails for anyone but the two people named in setup 001 and Renovate | A skipped required check counts as passed. Treenivihko fails every job this way; footy-trends fails its SonarCloud job but skips its CI jobs |
| Node from `.nvmrc`, at its latest release; the scanner uses it instead of downloading its own (`sonar.scanner.skipNodeProvisioning`) | `.nvmrc` is treenivihko's, keeping one copy of the version; the latest release and the scanner property are footy-trends' |
| Every action pinned to a commit, at its latest release, read from the action's own releases | Both apps pin; footy-trends' pins were current, treenivihko's setup-node one release behind |
| Tests are named to SonarCloud by pattern, `*.test.*` in a part's `tests/`, not by folder | A part without code has no `tests/` folder yet, and SonarCloud's documentation does not say whether a missing test folder fails the analysis. The same patterns leave the sources, since a file indexed as both aborts the scan |
| Coverage leaves out the files at the root (`sonar.coverage.exclusions=*`) | Vitest measures the three parts, and SonarCloud would score `vitest.config.ts` 0%. In SonarCloud's patterns `*` does not cross a `/`, so it names the root's files alone, and the two scopes match without a list to keep in step, which treenivihko needs a test for |
| Every language on Sonar way comprehensive; Automatic Analysis off | Both apps use the comprehensive profile, which SonarCloud now names as the former default's successor. With Automatic Analysis on, SonarCloud refuses the CI analysis |
| Sourcery's rule block 3 covers `.github/workflows/**` too | `decisions/007-sourcery-rules.md` left YAML out until a workflow arrived, and said setup 007 widens it. A workflow's comments explain its jobs and cite records, as code's do |
| The required checks are added here, which overrides `decisions/009-branch-protection.md`'s "no required status checks yet" | Its reason, that a check can be required only once it has reported, still holds: Step 5 runs after the first pull request's checks |
| Footy-trends' commit-message and issue-checkbox jobs are left out | They are check scripts, so they arrive with the checks package, shared with both apps |
