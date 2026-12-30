# @koodauspaja/presets

The Biome, TypeScript and Renovate settings koodauspaja's projects share, so
each project extends them instead of keeping its own copy, and the rules for
Claude Code every project works by. Node 26 or later.

```bash
npm install --save-dev --save-exact @koodauspaja/presets
```

| Preset | What it sets | A project extends it in |
|---|---|---|
| Biome | Biome's recommended rules, with unused variables, `any`, `console` and import cycles as errors; double quotes, semicolons, a 100-column line; files git ignores left out | `biome.json`: `{ "extends": ["@koodauspaja/presets/biome"] }` |
| TypeScript | Strict, an indexed value possibly undefined, unused names refused; Node's module resolution, `.ts` imports, and only syntax Node can strip, so Node runs the code without a build | `tsconfig.json`: `{ "extends": "@koodauspaja/presets/tsconfig-base.json" }`, with `"type": "module"` in `package.json` |
| Renovate | Monday-morning updates, labelled `dependencies`, each release 14 days old; GitHub Actions and a new Node major waiting for approval; even Node lines only; workbench's own releases proposed at once | `renovate.json`: `{ "extends": ["github>koodauspaja/workbench//presets/renovate-base#presets--v<version>"] }` |

The rules every project shares are `shared-rules.md`. A project pulls them
into its `CLAUDE.md` with one line, and adds below it what is particular to
the project:

```markdown
@node_modules/@koodauspaja/presets/shared-rules.md
```

Claude Code skips a file it cannot find without saying so, so the rules load
only once a version of the package that holds `shared-rules.md` is installed:
update the package before adding the line, install before starting Claude
Code on a fresh clone, and check that `/memory` lists the file. A rule changed
in workbench reaches the project with the next version of the package.

The Renovate preset is read from workbench's repository at a release tag, not
from this package, and Renovate proposes the next tag as it proposes the next
version of the package.

Why each setting is as it is: `decisions/` in
[koodauspaja/workbench](https://github.com/koodauspaja/workbench).
