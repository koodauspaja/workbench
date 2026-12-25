# 033 — The checks package on npm

Issue #33, split from #19 so the packaging is decided once for every check.
Miikka answered its two questions on 2026-12-25. Both apps' ways of running
their checks were read: footy-trends runs its scripts with `tsx`, and its
SonarCloud job installs every dependency beside `SONAR_TOKEN`; treenivihko runs
its gate with `node` and installs nothing in the job holding the token.

## Decisions

| Decision | Why |
|---|---|
| A job holding a secret fetches `@koodauspaja/checks` alone, at the version and hash the project's lockfile records, unpacks it, and runs a check's file from it, installing none of its dependencies; the package's README holds the step | Miikka: "fetch it alone without dependencies". It keeps treenivihko's rule, the stricter one, that no package's code runs beside a secret. The Sonar gate and the commit-subject check need none of the package's dependencies, the Markdown parser of `decisions/021-issue-checkbox-check.md` among them. The hash is the tarball's own, compared with the lockfile's: npm 12 changed the shape of `npm pack --json`, so the step does not read it. The version must be a plain release, and npm runs outside the checkout with npm's registry named, so it reads no `.npmrc` of the project's, whose cache or proxy settings could serve another tarball. A lockfile or `.npmrc` change that got past review can then choose no code but a release of the package on npm, if an older one; under a `pull_request` trigger the author can change the workflow itself, which no step guards against. Sourcery and the author's review raised it on the pull request |
| One command per check, prefixed: `koodauspaja-sonar-gate`, `koodauspaja-commit-subject`, `koodauspaja-issue-boxes`, each taking the arguments its check takes in workbench | Miikka: "one command per check with the prefix". Each name says what it does, and the prefix keeps them from clashing with other tools'. The usage each prints names its command |
| The package is built to JavaScript with TypeScript, `.ts` imports rewritten to `.js`, into `checks/dist`, which git ignores; workbench runs the checks from source | Node refuses TypeScript inside `node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`). The build needs no other tool: TypeScript is already workbench's |
| The release workflow builds in a job of its own that can write nothing, and the release job downloads the build | The build installs packages, and the release job holds write access and npm's identity token, so no package's code runs beside them |
| An entry file starts its check when `import.meta.main` says it is the file Node started, not when the script's path matches | An installed command is a link in `node_modules/.bin`, whose path is not the script's, so `decisions/019-strict-sonar-gate.md`'s path match would never start it; `import.meta.main` holds through the link. Each entry file starts with `#!/usr/bin/env node` for the command |
| The Sonar gate says where to run it when there is no `sonar-project.properties`, and prints its usage before reading the file | Run from a project's other folder, the built gate threw a stack trace instead |
| `checks/package.json` repeats the dependencies of the root `package.json`, which a test holds equal | Workbench installs from the root, and the package names its own. A test builds the package into a folder with no `node_modules` and runs its commands there, one through a link, so a check that came to need a dependency, or a command that would not start, fails it |
| The first version is `0.1.0` | As the presets' first was (`decisions/025-releases.md`) |
