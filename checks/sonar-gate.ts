#!/usr/bin/env node
/**
 * `koodauspaja-sonar-gate <pull request number | branch [commit]>`, run from
 * source in workbench: fails on any issue, hotspot or duplicated line
 * SonarCloud holds for that scope. Nothing runs when the file is imported.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/033-publish-checks.md
 * decisions/087-sonar-gate-branch.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startGate } from "./sonar-gate-steps.ts";

runWhenMain(import.meta.main, startGate);
