# Changelog

The releases of `@koodauspaja/checks`, newest first.

## 0.2.0 (2026-12-27)

### Features

- Release a project's parts with one tool, each version computed from its commits ([#48](https://github.com/koodauspaja/workbench/pull/48))

### Upgrading

The checks' commands keep their names, but each command's file moved from `dist/` to `dist/checks/`. A job that runs a check from the unpacked package by its file, as the README's step does, reads the file from the package's own command list instead, so it follows any later move too:

```bash
node "$RUNNER_TEMP/package/$(node -p "require('$RUNNER_TEMP/package/package.json').bin['koodauspaja-sonar-gate']")"
```

### Other changes

- Justify every decision on its own merits, naming no other project ([#47](https://github.com/koodauspaja/workbench/pull/47))

## 0.1.2 (2026-12-25)

### Other changes

- Fail a check whose API request does not answer within 30 seconds ([#41](https://github.com/koodauspaja/workbench/pull/41))

## 0.1.1 (2026-12-25)

### Other changes

- Give both npm packages a README and keywords, released as 0.1.1 ([#40](https://github.com/koodauspaja/workbench/pull/40))

## 0.1.0 (2026-12-25)

### Features

- Fail CI while SonarCloud holds any finding for the pull request or for main ([#34](https://github.com/koodauspaja/workbench/pull/34))
- Refuse a commit subject or title that names the review instead of the change ([#35](https://github.com/koodauspaja/workbench/pull/35))
- Fail a pull request while a box on the issue it closes is neither ticked nor explained ([#36](https://github.com/koodauspaja/workbench/pull/36))

### Other changes

- Publish the checks package to npm, one command per check ([#38](https://github.com/koodauspaja/workbench/pull/38))
