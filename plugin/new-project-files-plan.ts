/**
 * The files every new project shares, and what of them a repository lacks:
 * workbench's own copied, the plugin's templates filled in, and `package.json`
 * made from workbench's versions. Pure; the steps read and write GitHub.
 *
 * decisions/074-new-project-files.md
 */

/**
 * Files copied as workbench has them, at the same path.
 *
 * decisions/074-new-project-files.md
 */
export const COPIED = [
  ".github/ISSUE_TEMPLATE/chore.md",
  ".github/ISSUE_TEMPLATE/config.yml",
  ".github/PULL_REQUEST_TEMPLATE.md",
  ".sourcery.yaml",
  ".gitignore",
  ".nvmrc",
  ".npmrc",
] as const;

/**
 * Files filled in from the skill's `templates/<path>.tmpl`.
 *
 * decisions/074-new-project-files.md
 */
export const TEMPLATED = [
  ".github/ISSUE_TEMPLATE/feature.md",
  ".github/ISSUE_TEMPLATE/bug.md",
  "CLAUDE.md",
  "biome.json",
  "tsconfig.json",
  "vitest.config.ts",
  "renovate.json",
  "sonar-project.properties",
  ".github/workflows/ci.yml",
  ".github/workflows/pull-request-text.yml",
] as const;

/**
 * The title of the issue the files arrive under, found again by it on a rerun.
 *
 * decisions/074-new-project-files.md
 */
export const SETUP_TITLE = "Set up the way of working";

/**
 * The shared files `existing` lacks, in the order they are listed. The lockfile
 * comes only with `package.json`: one the project has is its own.
 *
 * decisions/074-new-project-files.md
 */
export function missingFiles(existing: readonly string[]): string[] {
  const present = new Set(existing);
  const all = [...COPIED, ...TEMPLATED, "package.json", "package-lock.json"];
  return all.filter(
    (path) => !present.has(path) && !(path === "package-lock.json" && present.has("package.json"))
  );
}

/**
 * `text` with each `{{key}}` replaced by its value; throws on a key with none,
 * so a template never ships half filled. A workflow's `${{ … }}` has spaces and
 * is left alone.
 *
 * decisions/074-new-project-files.md
 */
export function render(text: string, values: Readonly<Record<string, string>>): string {
  return text.replaceAll(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = values[key];
    if (value === undefined) throw new Error(`a template names {{${key}}}, which has no value`);
    return value;
  });
}

/**
 * The parts of workbench's own `package.json` a new project's is made from.
 *
 * decisions/074-new-project-files.md
 */
export type Workbench = {
  engines: Record<string, string>;
  packageManager: string;
  devDependencies: Record<string, string>;
};

/**
 * The tools a new project's checks run on, at workbench's own versions.
 *
 * decisions/074-new-project-files.md
 */
const TOOLS = ["@biomejs/biome", "@types/node", "@vitest/coverage-v8", "typescript", "vitest"];

/**
 * A new project's `package.json`: `npm run verify` as workbench runs it, on the
 * same tools at the same versions, and the presets and checks at their
 * released versions; Renovate moves them all from there.
 *
 * decisions/074-new-project-files.md
 */
export function packageJson(
  name: string,
  workbench: Workbench,
  released: { presets: string; checks: string }
): string {
  const tools = Object.fromEntries(
    TOOLS.map((tool) => {
      const version = workbench.devDependencies[tool];
      if (version === undefined) throw new Error(`workbench's package.json has no ${tool}`);
      return [tool, version];
    })
  );
  const manifest = {
    // npm refuses a name that is not lower case, or starts with a dot or an underscore.
    name: name.toLowerCase().replace(/^[._]+/, ""),
    private: true,
    type: "module",
    engines: workbench.engines,
    packageManager: workbench.packageManager,
    scripts: {
      lint: "biome check .",
      "lint:fix": "biome check --write .",
      typecheck: "tsc --noEmit",
      "test:unit": "vitest run --coverage",
      "test:shuffle": "vitest run --sequence.shuffle",
      verify: "npm run lint && npm run typecheck && npm run test:unit && npm run test:shuffle",
    },
    devDependencies: Object.fromEntries(
      Object.entries({
        ...tools,
        "@koodauspaja/checks": released.checks,
        "@koodauspaja/presets": released.presets,
      }).sort(([a], [b]) => a.localeCompare(b))
    ),
  };
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

/**
 * The setup issue's body: what arrives, and that the files a repository has
 * are left as they are. No boxes, so it passes the issue-boxes check as it is.
 *
 * decisions/074-new-project-files.md
 */
export function issueBody(files: readonly string[]): string {
  return [
    "## Summary",
    "The files every koodauspaja project shares, so the repository's first pull request runs the organisation's checks:",
    "",
    ...files.map((file) => `- \`${file}\``),
    "",
    "## Notes",
    "Opened by the new-project wizard, which writes only the files the repository does not have.",
    "",
  ].join("\n");
}
