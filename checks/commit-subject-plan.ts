/**
 * The rule that a commit's subject says what the commit changes, never which
 * review it answers. Pure; `commit-subject-steps.ts` reads the subjects.
 *
 * decisions/020-commit-subject-check.md
 */

/**
 * Phrases that make the review the subject: footy-trends' seven, and one for a
 * review's round. Each needs the review named in it, so a subject that only
 * mentions Sourcery, or an answer, passes.
 *
 * decisions/020-commit-subject-check.md
 */
export const PROCESS_PHRASES: readonly RegExp[] = [
  // "answer Sourcery's second review", "address review feedback", "respond to comments"
  /\b(?:answer|address|respond|repl(?:y|ie))\w*\s+(?:to\s+)?(?:\S+\s+){0,3}?(?:review|comment|finding|feedback|suggestion)s?\b/i,
  // "answer Sourcery", "address Sonar", "reply to the reviewer": the reviewer named instead
  /\b(?:answer|address|respond|repl(?:y|ie))\w*\s+(?:to\s+)?(?:the\s+)?(?:sourcery|sonar\w*|reviewers?)\b/i,
  // "fix review findings", "fix Sourcery's findings", "fix the SonarCloud review comments"
  /\bfix\w*\s+(?:the\s+)?(?:review|sourcery|sonar)\S*\s+(?:review\s+)?(?:finding|comment|issue|feedback)s?\b/i,
  // "fix findings from Sourcery review"
  /\bfix\w*\s+(?:the\s+)?(?:finding|comment|issue|feedback)s?\s+(?:from|of)\s+(?:the\s+)?(?:\S+\s+)?review\b/i,
  // "apply suggestions", "applied Sourcery's review suggestions"
  /\bappl(?:y|ie)\w*\s+(?:the\s+)?(?:(?:review|sourcery|sonar|code)\S*\s+){0,2}suggestions?\b/i,
  // "review round 2": with its number, so "review round-trip" passes
  /\breview\s+round\s+(?:#?\d+|one|two|three|four|five|six)\b/i,
  // "per Sourcery review"
  /\bper\s+(?:the\s+)?(?:(?:sourcery|sonar|code)\S*\s+)?review\b/i,
  // "answer the second Sourcery round": a round named by the reviewer or the review,
  // so a workout's rounds pass
  /\b(?:answer|address|respond|repl(?:y|ie))\w*\s+(?:to\s+)?(?:the\s+)?(?:(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|next|final|\d+(?:st|nd|rd|th))\s+)?(?:sourcery|sonar|review)\S*\s+rounds?\b/i,
];

/**
 * Where a subject's clauses meet: punctuation, or "and", "or", "but". A phrase
 * is read within one clause, so "answers come from the cache, and the comments
 * table is dropped" names no review.
 *
 * decisions/020-commit-subject-check.md
 */
const CLAUSE_BREAK = /[,;:—]|\s(?:and|or|but)\s/i;

/**
 * The words in `subject` that name the review, or `null` when none do.
 *
 * decisions/020-commit-subject-check.md
 */
export function processPhrase(subject: string): string | null {
  for (const clause of subject.split(CLAUSE_BREAK)) {
    for (const pattern of PROCESS_PHRASES) {
      const match = pattern.exec(clause);
      if (match !== null) return match[0];
    }
  }
  return null;
}

/**
 * A commit message's subject: its first line that is not blank. `git commit -m`
 * keeps a first line starting with `#`, and the editor puts git's comments below.
 *
 * decisions/020-commit-subject-check.md
 */
export function subjectOf(message: string): string {
  return (message.split(/\r?\n/).find((line) => line.trim() !== "") ?? "").trim();
}

/**
 * A refused subject, with its commit when it has one.
 *
 * decisions/020-commit-subject-check.md
 */
export interface Offender {
  commit: string | null;
  subject: string;
  phrase: string;
}

/**
 * What a refused subject is told: which words name the review, and what to
 * write instead.
 *
 * decisions/020-commit-subject-check.md
 */
export function refusal(offenders: readonly Offender[]): string[] {
  const count =
    offenders.length === 1 ? "a commit subject names" : `${offenders.length} commit subjects name`;
  return [
    `Refused: ${count} the review instead of the change:`,
    ...offenders.map(({ commit, subject, phrase }) => {
      const where = commit === null ? "" : `${commit.slice(0, 7)} `;
      return `  ${where}${subject}  ("${phrase}")`;
    }),
    "",
    "Say what the commit changes, as a reader of git log needs it:",
    "  feat: check that an applied migration is never edited",
    "not which review it answers:",
    "  fix: answer the second Sourcery round",
  ];
}
