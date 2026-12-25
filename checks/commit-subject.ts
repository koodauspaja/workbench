/**
 * `node checks/commit-subject.ts --message <file> | --subject <text> |
 * <base>..<head>`: refuses a subject that names the review instead of the
 * change. Nothing runs when the file is only imported.
 *
 * decisions/020-commit-subject-check.md
 */

import { startCheck } from "./commit-subject-steps.ts";
import { runWhenMain } from "./lib/command.ts";

runWhenMain(process.argv, "checks/commit-subject.ts", startCheck);
