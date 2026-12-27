/**
 * What every check and release command shares: where it writes, the verdict a
 * check gives, and how each runs as a command while staying importable by its
 * tests.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/027-release-tool.md
 */

/**
 * Where a check writes, a line at a time.
 *
 * decisions/019-strict-sonar-gate.md
 */
export interface Output {
  out(line: string): void;
  err(line: string): void;
}

/**
 * A check's answer: whether it passed, and the lines that say why.
 *
 * decisions/019-strict-sonar-gate.md
 */
export interface Verdict {
  passed: boolean;
  lines: string[];
}

/**
 * Reads one JSON answer from an API path.
 *
 * decisions/019-strict-sonar-gate.md
 */
export type ReadJson = (path: string) => Promise<unknown>;

/**
 * The process's own streams.
 *
 * decisions/019-strict-sonar-gate.md
 */
export function processOutput(): Output {
  return {
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
  };
}

/**
 * Runs a check and turns its verdict into lines and an exit code. A check that
 * throws fails, saying what could not be done: an unread answer is never a pass.
 *
 * decisions/019-strict-sonar-gate.md
 */
export async function conclude(
  output: Output,
  failure: string,
  check: () => Promise<Verdict>
): Promise<number> {
  try {
    const { passed, lines } = await check();
    for (const line of lines) (passed ? output.out : output.err)(line);
    return passed ? 0 : 1;
  } catch (error) {
    output.err(`${failure}: ${error instanceof Error ? error.message : String(error)}`);
    return 1;
  }
}

/**
 * Starts `start` when this process was started on the calling file, which
 * passes `import.meta.main`, and sets the exit code it resolves to; does
 * nothing when the file is only imported. `import.meta.main` holds through an
 * installed command's link, where the script's path does not.
 *
 * decisions/019-strict-sonar-gate.md
 * decisions/033-publish-checks.md
 */
export function runWhenMain(isMain: boolean, start: () => Promise<number>): void {
  if (!isMain) return;
  void start().then((code) => {
    process.exitCode = code;
  });
}
