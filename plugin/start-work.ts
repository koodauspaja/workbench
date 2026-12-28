/**
 * The plugin's `start-work` command, which its skills run: Starts work on an agreed issue: its card to In Progress, then its branch.
 * Nothing runs when it is imported.
 *
 * decisions/053-plugin.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./start-work-steps.ts";

runWhenMain(import.meta.main, startCommand);
