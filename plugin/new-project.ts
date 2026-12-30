/**
 * The plugin's `new-project` command, which its skill runs: sets a new
 * project's repository, board and rules up on GitHub. Nothing runs when it is
 * imported.
 *
 * decisions/073-new-project-github.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./new-project-steps.ts";

runWhenMain(import.meta.main, startCommand);
