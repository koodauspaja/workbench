# 006 — Project init

## Goal

The tooling runs locally and `npm run verify` passes. It arrives with the
clone; this step installs what it runs on. There is no setup script: the setup
is three commands.

---

## Step 1 — Node and npm

Node 26 or later, and npm 12 or later. `.nvmrc` names 26, and `packageManager`
in `package.json` records the exact npm for CI to install (setup 007); npm
itself does not read it, and locally any npm 12 is accepted. With nvm:

```bash
nvm install    # reads .nvmrc
nvm use
```

Node 26 comes with npm 12. `.npmrc` sets `engine-strict`, so `npm ci` refuses
a Node or npm older than `engines` allows, rather than installing anyway, and
`save-exact`, so a dependency is added at an exact version.

## Step 2 — Install

```bash
npm ci
```

npm runs a package's install scripts only when `allowScripts` in
`package.json` approves it. `fsevents`, the macOS file watcher, is approved. If
`npm ci` warns that another package's script was blocked, read what it runs
before approving it with `npm install-scripts approve <package>@<version>`,
which records the approval in `package.json`.

## Step 3 — Verify

```bash
npm run verify
```

| Stage | Command | Fails when |
|---|---|---|
| Lint and format | `npm run lint` | Biome finds a problem; `npm run lint:fix` applies the safe fixes |
| Types | `npm run typecheck` | The strict type check fails |
| Unit tests | `npm run test:unit` | A test fails, or coverage is under 100% on any metric. A source file in `plugin/`, `checks/` or `presets/` counts even when no test imports it |
| Shuffled run | `npm run test:shuffle` | A test passes only in its usual order |

It stops at the first failure. The tests in `presets/tests/presets.test.ts` run Biome
and TypeScript with the presets on small files, so a preset that stops
catching what it promises fails here.

---

## Where the configuration lives

| What | File |
|---|---|
| Node and npm | `.nvmrc`, `.npmrc`, `package.json` (`engines`, `packageManager`) |
| Lint and format | `presets/biome-base.json`, which the root `biome.json` extends |
| TypeScript | `presets/tsconfig-base.json`, which the root `tsconfig.json` extends. It resolves imports as Node does, so a relative import names its file's extension, and needs `"type": "module"` in `package.json` |
| Tests and coverage | `vitest.config.ts`; tests in each part's `tests/` folder, mirroring the part's own folders, as the presets' tests in `presets/tests/presets.test.ts` |
| Scripts | `package.json` |

**Workbench's own settings are the shared presets.** The root files only
extend `presets/`, so the settings a new project starts from are the ones this
repository runs on every day. A change to a setting goes in the preset. The
presets are named `-base` because Biome reads any `biome.json` below the root as
a second root configuration and stops.

The TypeScript preset is for type checking: it sets `noEmit` and
`allowImportingTsExtensions`. A project that compiles to JavaScript sets both to
`false` in its own `tsconfig.json`.

---

## Done when

- [ ] `npm ci` installs on Node 26 with no blocked install script
- [ ] `npm ci` refuses an older Node
- [ ] `npm run verify` passes

## Next

The next step, CI and SonarCloud, is written when it is stood up.
