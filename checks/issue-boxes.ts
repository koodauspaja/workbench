/**
 * `GITHUB_REPOSITORY=owner/name node checks/issue-boxes.ts <pull request>`:
 * fails while a box on an issue the pull request closes is neither ticked nor
 * explained. Nothing runs when this file is imported.
 *
 * decisions/021-issue-checkbox-check.md
 */

import { startCheck } from "./issue-boxes-steps.ts";
import { runWhenMain } from "./lib/command.ts";

runWhenMain(process.argv, "checks/issue-boxes.ts", startCheck);
