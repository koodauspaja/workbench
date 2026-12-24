/**
 * `node checks/sonar-gate.ts <pull request number | main [commit]>`: fails on
 * any issue, hotspot or duplicated line SonarCloud holds for that scope.
 * Nothing runs when the file is only imported.
 *
 * decisions/019-strict-sonar-gate.md
 */

import { runWhenMain } from "./lib/command.ts";
import { startGate } from "./sonar-gate-steps.ts";

runWhenMain(process.argv, "checks/sonar-gate.ts", startGate);
