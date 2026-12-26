#!/usr/bin/env node
/**
 * `koodauspaja-release`, in a release workflow: publishes, tags and writes the
 * GitHub release of each part whose version is not yet released. Nothing runs
 * when it is imported.
 *
 * decisions/027-release-tool.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./release-steps.ts";

runWhenMain(import.meta.main, startCommand);
