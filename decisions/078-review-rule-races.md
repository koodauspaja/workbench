# 078 — Review rule 5 rules out races during a command's run

Chore #78. Repository review rule 5 tells Sourcery how this repository's
tools are run (`decisions/007-sourcery-rules.md`), and already rules out
scaling and concurrent users. On the new-project wizard's GitHub part,
Sourcery still raised, in each of three rounds, findings about someone or a
second run changing GitHub between the command reading it and writing it.
Each was answered as a limit accepted when the wizard was agreed. Miikka asked
for the rule to say so: "file the rule 5 chore", then "go ahead with #78".
This record adds to rule 5; 007 stays as it was.

## Decisions

| Decision | Why |
|---|---|
| Rule 5 says a change made on GitHub between a command reading something and writing it, and two runs of one command at the same time, are not findings, since one person runs a command on a repository at a time | That is how the commands are run; guarding each read against a concurrent writer would add code for a case that does not happen, and every review raised it again |
| A command changing or overwriting what it was not asked to, and a risk a fork's pull request brings, stay findings, said in the rule's text beside the exclusion | The sentence rules out races, not a command doing more than it should, nor what a fork's pull request may bring; said beside it, the exclusion cannot be read as covering them |
| The rule's text changes in setup 004 and `REVIEW_RULES.md` in one pull request, and on Sourcery's dashboard by hand once it merges | As `CLAUDE.md` asks of every rule change: the dashboard is not in the repository |
