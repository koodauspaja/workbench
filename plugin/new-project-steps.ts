/**
 * Sets a new project up on GitHub as setups 001, 002 and 005 say: its
 * repository and settings, labels, ruleset, workflow variables and board, each
 * read first and changed only where it differs, then its shared files as its
 * first pull request. GitHub's CLI is passed in.
 *
 * decisions/073-new-project-github.md
 * decisions/074-new-project-files.md
 */

import { type Output, processOutput } from "../shared/command.ts";
import { runGh } from "../shared/programs.ts";
import { boardsOf, type Gh, ghJson, ghText, graphql, printable } from "./github.ts";
import { defaultFilesDeps, type FilesDeps, files } from "./new-project-files-steps.ts";
import {
  hasDefaultStatuses,
  hasDefaultViews,
  LABELS,
  labelsToCreate,
  missingStatuses,
  RULESET,
  STATUS_OPTIONS,
  settingsToChange,
  statusOptions,
  WORKFLOW_VARIABLES,
} from "./new-project-plan.ts";

/**
 * How to run the command.
 *
 * decisions/073-new-project-github.md
 */
export const USAGE = "Usage: node new-project.ts <owner/name> <public|private>";

/**
 * Creates the repository when it does not exist, with a README, so it has a
 * default branch for the ruleset; an existing one is left as it is. Answers
 * its visibility, which the later steps follow.
 *
 * decisions/073-new-project-github.md
 */
function repository(gh: Gh, output: Output, repo: string, visibility: string): string {
  const ran = gh(["repo", "view", repo, "--json", "visibility", "--jq", ".visibility"]);
  if (ran.ok) {
    const actual = ran.stdout.trim().toLowerCase();
    output.out(`Repository: ${repo} exists already, ${actual}`);
    return actual;
  }
  // Only a repository GitHub says is not there is created; any other failure is a fault.
  if (!ran.stderr.includes("Could not resolve to a Repository")) {
    throw new Error(`gh repo view failed: ${ran.stderr.trim()}`);
  }
  const create = ["repo", "create", repo, `--${visibility}`, "--disable-wiki", "--add-readme"];
  ghText(gh, create);
  output.out(`Repository: created ${repo}, ${visibility}`);
  return visibility;
}

/**
 * Sets the merge settings and the wiki where they differ.
 *
 * decisions/073-new-project-github.md
 */
function settings(gh: Gh, output: Output, repo: string): void {
  const change = settingsToChange(ghJson(gh, ["api", `repos/${repo}`]) as Record<string, unknown>);
  const names = Object.keys(change);
  if (names.length === 0) {
    output.out("Settings: as they should be already");
    return;
  }
  const fields = Object.entries(change).flatMap(([name, value]) => [
    typeof value === "boolean" ? "-F" : "-f",
    `${name}=${value}`,
  ]);
  ghText(gh, ["api", `repos/${repo}`, "-X", "PATCH", ...fields]);
  output.out(`Settings: set ${names.join(", ")}`);
}

/**
 * A repository's security settings, each with its status.
 *
 * decisions/073-new-project-github.md
 */
type Analysis = Record<string, { status: string } | undefined>;

/**
 * Turns on secret scanning and push protection; where GitHub does not offer
 * them, as on a private repository of a free plan, says so and goes on.
 *
 * decisions/073-new-project-github.md
 */
function secretScanning(gh: Gh, output: Output, repo: string): void {
  // A private repository on a free plan has no such section at all.
  const now = (ghJson(gh, ["api", `repos/${repo}`]) as { security_and_analysis?: Analysis })
    .security_and_analysis;
  const names = ["secret_scanning", "secret_scanning_push_protection"];
  if (names.every((name) => now?.[name]?.status === "enabled")) {
    output.out("Secret scanning: on already, with push protection");
    return;
  }
  const body = {
    security_and_analysis: Object.fromEntries(names.map((name) => [name, { status: "enabled" }])),
  };
  const ran = gh(["api", `repos/${repo}`, "-X", "PATCH", "--input", "-"], JSON.stringify(body));
  if (ran.ok) {
    // GitHub may accept the change yet leave off what the plan does not offer.
    const after = (JSON.parse(ran.stdout) as { security_and_analysis?: Analysis })
      .security_and_analysis;
    output.out(
      names.every((name) => after?.[name]?.status === "enabled")
        ? "Secret scanning: turned on, with push protection"
        : "Secret scanning: not available here, GitHub left it off"
    );
    return;
  }
  // Only GitHub's plan saying it does not offer it; any other refusal is a fault.
  if (!ran.stderr.includes("not available")) throw new Error(`gh api failed: ${ran.stderr.trim()}`);
  output.out(`Secret scanning: not available here, ${printable(ran.stderr.trim())}`);
}

/**
 * Creates the kinds' labels the repository lacks.
 *
 * decisions/073-new-project-github.md
 */
function labels(gh: Gh, output: Output, repo: string): void {
  const existing = ghText(gh, ["api", "--paginate", `repos/${repo}/labels`, "--jq", ".[].name"])
    .split("\n")
    .filter((name) => name !== "");
  const created = labelsToCreate(existing).filter((label) => {
    const create = ["label", "create", label.name, "--repo", repo, "--color", label.color];
    const ran = gh([...create, "--description", label.description]);
    // GitHub adds a new repository's default labels a moment after creating it.
    if (!ran.ok && !ran.stderr.includes("already exists")) {
      throw new Error(`gh label create failed: ${ran.stderr.trim()}`);
    }
    return ran.ok;
  });
  output.out(
    created.length === 0
      ? `Labels: ${LABELS.map((label) => label.name).join(", ")} exist already`
      : `Labels: created ${created.map((label) => label.name).join(", ")}`
  );
}

/**
 * The repository's one linked board, created and linked when it has none;
 * null, said, when it has several.
 *
 * decisions/073-new-project-github.md
 */
function board(gh: Gh, output: Output, repo: string): { id: string; created: boolean } | null {
  const boards = boardsOf(gh, repo);
  if (boards.length > 1) {
    output.out(`Board: the repository has ${boards.length} boards; set the one to use by hand`);
    return null;
  }
  if (boards.length === 1) {
    output.out(`Board: ${printable((boards[0] as { title: string }).title)} is linked already`);
    return { id: (boards[0] as { id: string }).id, created: false };
  }
  const [owner, name] = repo.split("/") as [string, string];
  const made = ghJson(gh, [
    "project",
    "create",
    "--owner",
    owner,
    "--title",
    name,
    "--format",
    "json",
  ]) as {
    id: string;
    number: number;
  };
  const link = ["project", "link", String(made.number), "--owner", owner, "--repo", repo];
  const linked = gh(link);
  // Unlinked, the board is invisible to a rerun, which would create another.
  if (!linked.ok) {
    throw new Error(
      `created board ${made.number} but could not link it, ${linked.stderr.trim()}; link it with gh ${link.join(" ")} before running again`
    );
  }
  output.out(`Board: created ${name}, linked to ${repo}`);
  return { id: made.id, created: true };
}

/**
 * The board's `Status` field, views and visibility, read through its node.
 *
 * decisions/073-new-project-github.md
 */
const BOARD_QUERY = `query($id: ID!) { node(id: $id) { ... on ProjectV2 {
  public
  field(name: "Status") { ... on ProjectV2SingleSelectField { id options { id name } } }
  views(first: 20) { nodes { id name layout } }
} } }`;

/**
 * A board as the board step reads it.
 *
 * decisions/073-new-project-github.md
 */
type BoardNode = {
  public: boolean;
  field: { id: string; options: { id: string; name: string }[] };
  views: { nodes: { id: string; name: string; layout: string }[] };
};

/**
 * Gives a board the five statuses and a Board view, each only where it is
 * still as GitHub makes it, and a board this run created the repository's
 * visibility; anything else is only reported on, since it may be someone's choice.
 *
 * decisions/073-new-project-github.md
 */
function columns(
  gh: Gh,
  output: Output,
  board: { id: string; created: boolean },
  visibility: string
): void {
  const { node } = graphql(gh, BOARD_QUERY, { id: board.id }) as { node: BoardNode };
  const statuses = hasDefaultStatuses(node.field.options);
  const views = hasDefaultViews(node.views.nodes);
  if (statuses) {
    setStatuses(gh, output, node.field);
  } else {
    const missing = missingStatuses(node.field.options);
    output.out(
      missing.length === 0
        ? `Statuses: ${STATUS_OPTIONS.map((option) => option.name).join(", ")} already`
        : `Statuses: the board lacks ${missing.join(", ")}; it has been changed by hand, so add them in its settings`
    );
  }
  if (views) {
    const rename = `mutation($view: ID!) { updateProjectV2View(input: {
      viewId: $view, name: "Board", layout: BOARD_LAYOUT }) { clientMutationId } }`;
    graphql(gh, rename, { view: (node.views.nodes[0] as { id: string }).id });
    output.out("View: Board, laid out as a board");
  } else if (
    node.views.nodes.some((view) => view.name === "Board" && view.layout === "BOARD_LAYOUT")
  ) {
    output.out("View: Board already");
  } else {
    output.out("View: the board has no view named Board laid out as a board; left as it is");
  }
  if (visibility !== "public" || node.public) return;
  // An existing private board may hold what is not for everyone, so only a new one opens.
  if (!board.created) {
    output.out("Visibility: the board is private while the repository is public; left as it is");
    return;
  }
  const open = `mutation($project: ID!) { updateProjectV2(input: {
    projectId: $project, public: true }) { clientMutationId } }`;
  graphql(gh, open, { project: board.id });
  output.out("Visibility: the board is public, as the repository is");
}

/**
 * Replaces GitHub's statuses with the five in one change that keeps the ids of
 * those the board has.
 *
 * decisions/073-new-project-github.md
 */
function setStatuses(gh: Gh, output: Output, field: BoardNode["field"]): void {
  const options = statusOptions(field.options);
  const query = `mutation($field: ID!, $options: [ProjectV2SingleSelectFieldOptionInput!]!) {
    updateProjectV2Field(input: { fieldId: $field, singleSelectOptions: $options }) { clientMutationId } }`;
  ghText(
    gh,
    ["api", "graphql", "--input", "-"],
    JSON.stringify({ query, variables: { field: field.id, options } })
  );
  output.out(`Statuses: set ${STATUS_OPTIONS.map((option) => option.name).join(", ")}`);
}

/**
 * Creates the default branch's ruleset when the repository has none named
 * `main`; one that exists is left as it is, and where the plan has none, said.
 *
 * decisions/073-new-project-github.md
 */
function ruleset(gh: Gh, output: Output, repo: string): void {
  const read = gh(["api", "--paginate", `repos/${repo}/rulesets`, "--jq", ".[].name"]);
  if (!read.ok) {
    planLimit(output, "Ruleset", read.stderr);
    return;
  }
  if (read.stdout.split("\n").includes(RULESET.name)) {
    output.out("Ruleset: main exists already");
    return;
  }
  const path = `repos/${repo}/rulesets`;
  const made = gh(["api", path, "-X", "POST", "--input", "-"], JSON.stringify(RULESET));
  if (!made.ok) {
    planLimit(output, "Ruleset", made.stderr);
    return;
  }
  output.out("Ruleset: created main");
}

/**
 * Says a step is not on the plan, as when a free plan's private repository
 * has no rulesets, whatever plan GitHub names; throws on any other failure.
 *
 * decisions/073-new-project-github.md
 */
function planLimit(output: Output, step: string, stderr: string): void {
  if (!/Upgrade to GitHub/.test(stderr)) throw new Error(`gh api failed: ${stderr.trim()}`);
  output.out(`${step}: not available here, ${printable(stderr.trim())}`);
}

/**
 * Names the person running it in the workflow variables the repository lacks,
 * for both owner and collaborator, which `gh variable set` changes later.
 *
 * decisions/073-new-project-github.md
 */
function variables(gh: Gh, output: Output, repo: string): void {
  const list = [
    "api",
    "--paginate",
    `repos/${repo}/actions/variables`,
    "--jq",
    ".variables[].name",
  ];
  const existing = new Set(ghText(gh, list).split("\n"));
  const missing = WORKFLOW_VARIABLES.filter((name) => !existing.has(name));
  if (missing.length === 0) {
    output.out("Variables: OWNER_USERNAME and COLLABORATOR_USERNAME exist already");
    return;
  }
  const login = ghText(gh, ["api", "user", "--jq", ".login"]).trim();
  for (const name of missing)
    ghText(gh, ["variable", "set", name, "--repo", repo, "--body", login]);
  output.out(`Variables: set ${missing.join(", ")} to ${login}`);
}

/**
 * Keeps the workflows' token read-only, as setup 001 says; a workflow that
 * needs more asks for it in its own permissions.
 *
 * decisions/073-new-project-github.md
 */
function workflowToken(gh: Gh, output: Output, repo: string): void {
  const path = `repos/${repo}/actions/permissions/workflow`;
  if (ghText(gh, ["api", path, "--jq", ".default_workflow_permissions"]).trim() === "read") {
    output.out("Workflow token: read-only already");
    return;
  }
  ghText(gh, ["api", path, "-X", "PUT", "-f", "default_workflow_permissions=read"]);
  output.out("Workflow token: now read-only");
}

/**
 * Requires approval for workflows from every outside collaborator's fork, on
 * a public repository, which anyone can fork; a private one has no such setting.
 *
 * decisions/073-new-project-github.md
 */
function forkApproval(gh: Gh, output: Output, repo: string, visibility: string): void {
  if (visibility !== "public") {
    output.out("Fork approval: not needed, the repository is private");
    return;
  }
  const path = `repos/${repo}/actions/permissions/fork-pr-contributor-approval`;
  const policy = () => ghText(gh, ["api", path, "--jq", ".approval_policy"]).trim();
  if (policy() === "all_external_contributors") {
    output.out("Fork approval: required for all outside collaborators already");
    return;
  }
  ghText(gh, ["api", path, "-X", "PUT", "-f", "approval_policy=all_external_contributors"]);
  // Just after a repository is created, GitHub accepts this change and drops it.
  output.out(
    policy() === "all_external_contributors"
      ? "Fork approval: now required for all outside collaborators"
      : "Fork approval: GitHub has not kept the change yet, as happens just after a repository is created; run the command again in a minute"
  );
}

/**
 * Sets `repo` up, step by step, in the order the setup steps take, its files
 * last.
 *
 * decisions/073-new-project-github.md
 * decisions/074-new-project-files.md
 */
export function newProject(
  gh: Gh,
  output: Output,
  repo: string,
  asked: string,
  deps: FilesDeps = defaultFilesDeps
): void {
  const visibility = repository(gh, output, repo, asked);
  settings(gh, output, repo);
  secretScanning(gh, output, repo);
  labels(gh, output, repo);
  ruleset(gh, output, repo);
  variables(gh, output, repo);
  forkApproval(gh, output, repo, visibility);
  workflowToken(gh, output, repo);
  // Last, so that a board that fails leaves no protection of the repository undone.
  const made = board(gh, output, repo);
  if (made !== null) columns(gh, output, made, visibility);
  // The files' pull request runs the checks the steps above set up.
  files(gh, output, repo, deps);
}

/**
 * The command: arguments in, an exit code out.
 *
 * decisions/073-new-project-github.md
 * decisions/074-new-project-files.md
 */
export function runCommand(
  argv: readonly string[],
  gh: Gh,
  output: Output,
  deps: FilesDeps = defaultFilesDeps
): number {
  const [repo = "", visibility = "", ...rest] = argv.slice(2);
  const named = /^[\w.-]+\/[\w.-]+$/.test(repo);
  if (!named || !["public", "private"].includes(visibility) || rest.length > 0) {
    output.err(USAGE);
    return 1;
  }
  try {
    newProject(gh, output, repo, visibility, deps);
    return 0;
  } catch (error) {
    output.err(`Could not set up ${repo}: ${printable((error as Error).message)}`);
    return 1;
  }
}

/**
 * Runs the command on this process's arguments and streams.
 *
 * decisions/073-new-project-github.md
 */
export function startCommand(): Promise<number> {
  return Promise.resolve(runCommand(process.argv, runGh, processOutput()));
}
