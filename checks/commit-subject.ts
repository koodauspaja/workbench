#!/usr/bin/env node

/**
 * `koodauspaja-commit-subject --message <file> | --subject <text> |
 * <base>..<head>`, run from source in workbench: refuses a subject that names
 * the review instead of the change. Nothing runs when the file is imported.
 *
 * decisions/020-commit-subject-check.md
 * decisions/033-publish-checks.md
 */

import { runWhenMain } from "../shared/command.ts";
import { startCheck } from "./commit-subject-steps.ts";

runWhenMain(import.meta.main, startCheck);
