# 037 — Every published part has a README and keywords

Chore #37, asked for by Miikka while #33 was in progress ("new issue: readme to
all packages", then "update the readme issue, adding keywords to packages").
`@koodauspaja/presets` 0.1.0 was published with neither, and its npm page said
it had no README; the checks got their README in #33. Neither app publishes a
package, so neither had one to compare.

## Decisions

| Decision | Why |
|---|---|
| Each part ships with a `README.md`, published in its package: what it is, how a project installs and uses it, and where the reasons are | A package's README is its page on npm and its folder's page on GitHub, and the first thing a project reads before extending it. The checks' README of #33 set the shape |
| An npm part names `keywords`, chosen for what it holds: the presets for Biome, TypeScript and Renovate configuration; the checks for SonarCloud, commit messages, GitHub and CI | npm's search reads them, and neither package had any |
| Each part's tests fail when its README, or an npm part's keywords, are missing, and the presets' when a file the manifest publishes does not exist | Nothing failed when the presets shipped without a README. The plugin, which publishes no npm package, gets its README with its first release, as setup 009 now says |
| Both packages released as `0.1.1` | A patch: the packages' code and settings are unchanged, and only a release puts a README and keywords on npm |
