#!/usr/bin/env node
/**
 * `koodauspaja-release-pr [--dry-run] [--pre <id>]`: opens the pull request
 * that releases each changed part, with its version and changelog entry
 * written. Nothing runs when it is imported.
 *
 * decisions/027-release-tool.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./release-pr-steps.ts";

runWhenMain(import.meta.main, startCommand);
