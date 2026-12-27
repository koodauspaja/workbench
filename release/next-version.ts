#!/usr/bin/env node
/**
 * `koodauspaja-next-version [--json] [--pre <id>] [<commit>]`: prints each
 * part's next version and the changes going into it. Nothing runs when it is
 * imported.
 *
 * decisions/027-release-tool.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCommand } from "./next-version-steps.ts";

runWhenMain(import.meta.main, startCommand);
