#!/usr/bin/env node

/**
 * `GITHUB_REPOSITORY=owner/name koodauspaja-issue-boxes <pull request>`, run
 * from source in workbench: fails while a box on an issue the pull request
 * closes is neither ticked nor explained. Nothing runs when it is imported.
 *
 * decisions/021-issue-checkbox-check.md
 * decisions/033-publish-checks.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCheck } from "./issue-boxes-steps.ts";

runWhenMain(import.meta.main, startCheck);
