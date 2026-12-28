---
name: self-review
description: The pass over your own diff before the first push, for the classes of defect review keeps finding. Use before opening a pull request, and on what each later push changes.
---

# Self-review

The defects reviewers keep finding, each with the check that catches it. Run
it on the diff as it will be pushed, before the first push, and again on what
each later push changes. It takes minutes; a review round takes longer.

The general classes are below. **A project's own** are in its
`.claude/self-review.md`, when it has one: the classes its own reviews have
found, such as its interface's language or the data it must never expose.
Read that file and go through its classes too.

## The pass

1. **Read the whole diff** as if someone else wrote it.
2. **Go through every class**, the project's included, and for each the diff
   touches, do its counter. Say which do not apply, in a line each, rather
   than skipping the list.
3. **Run the mutation for every test added** (class 4). It is not optional.
4. **Read each commit's subject** about to be pushed against the project's
   rule on commit subjects, a review round's fix included: it says what the
   commit changes, never which round or finding it answers.
5. **Run the project's own check** before every push, as its `CLAUDE.md`
   names it: lint, types, the tests at their coverage, in a shuffled order
   too where the project has one.
6. **Write in the pull request** what the pass changed, or that it found
   nothing.

## The classes

### 1. Prose that contradicts the code

**Looks like:** a comment naming the wrong function, a spec or a document
describing behaviour the code has since changed, a count in prose written
before one more was added.

**Counter:** when behaviour changes, search for the old behaviour's *words*,
not only its code: the value, the name, the mechanism, across the decision
records, documents, comments, skills and tests.

### 2. A check and an action on different states

**Looks like:** a value read, then a write based on it, with nothing stopping
the state changing in between; a response applied after the user has moved
on; a gate passed on one commit and a merge of a later one.

**Counter:** for every read whose answer decides a later action, name what
keeps the state from changing in between: a transaction, a lock, a version,
a fresh read just before acting. "Nothing usually does" is the finding.

### 3. A check that passes what it cannot classify

**Looks like:** an identity matched by "contains" rather than equality; one
page of results read as all of them; a body that starts like the expected one
accepted without reading the rest; a command's error taken for its answer.

**Counter:** for every check, gate or classifier, ask what it does with an
input it does not recognise, and make that answer "fail". Match identities
exactly, read every page, and name what passes rather than what fails.

### 4. A test that proves nothing

**Looks like:** a test that still passes with the behaviour it names deleted;
a fixture that cannot show the difference; a test asserting the wrong answer,
and so protecting the bug; a test passing only because the one before it left
a mock set up.

**Counter: run the mutation.** Break the behaviour the test names, watch the
test fail, then restore. If it does not fail, it is decoration. Reset mocks'
implementations, not only their calls, between tests.

### 5. A failure that looks like an answer

**Looks like:** a failed lookup returned as an empty list, then shown as
"nothing here"; a rejected promise nobody catches; a failure turned into a
plausible wrong value.

**Counter:** for each new call that can fail, say in the diff who catches it
and what the user sees. A failure never shares a value with "there is
nothing".

### 6. The same value under two normalisations

**Looks like:** input lower-cased on one side and compared case-sensitively on
the other; paths built with one separator and matched with another.

**Counter:** where a value crosses a boundary, write its canonical form once
and convert at the edge, then find every other place that compares the same
value: this class comes in pairs.

### 7. A parser that accepts too much

**Looks like:** `Number("")` is `0`, `parseInt("2abc")` is `2`, a pattern
anchored so a prefix walks past it.

**Counter:** write down what the field is, then test its boundary from both
sides: the largest value accepted and the smallest refused. Keep the rule in
one place.

### 8. A guard on the named line only

**Looks like:** validation added where a reviewer pointed, while another path
that takes the same input parses it with its own copy of the rule.

**Counter:** after a fix, search for every other reader of the same input. Two
readers means one shared function, not two guards.

### 9. What a check cannot see

**Looks like:** a rule over files relied on for a pull request's description,
which it never sees; a coverage report trusted for a file no test imports,
which is missing from it rather than at 0%.

**Counter:** for every check the work leans on, name what it cannot see and
who covers that instead; if nobody does, cover it here or write the gap down
where the next reader finds it.

### 10. A failure or a write that leaves no record

**Looks like:** a write that returns success with no log line; a refusal
recorded nowhere; a log line carrying a person's name because it was to hand.

**Counter:** for each new call that can fail, name the line it logs; for each
write to shared data, the line saying who did what, with what outcome. Then
read each line's fields: identifiers only, no personal data.

### 11. A cached value shared between readers

**Looks like:** one address for every user's picture, cached for a year, so
the next user on the same device sees the last one's.

**Counter:** for anything cached, name what changes it when the content
changes, and what keeps one reader's copy from another. A timestamp answers
the first and not the second.
