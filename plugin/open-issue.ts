/**
 * The plugin's `open-issue` command, which its skills run: Opens an issue with its label and Issue Type, and sees it onto the board.
 * Nothing runs when it is imported.
 *
 * decisions/053-plugin.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./open-issue-steps.ts";

runWhenMain(import.meta.main, startCommand);
