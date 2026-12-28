/**
 * The plugin's `sourcery` command, which its skills run: Says whether Sourcery's review of a pull request's head is enough to hand it off.
 * Nothing runs when it is imported.
 *
 * decisions/053-plugin.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./sourcery-steps.ts";

runWhenMain(import.meta.main, startCommand);
