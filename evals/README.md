# Evals of the language of a guide

Each task in `tasks/` is a repository with a finished change and a guide that has routes but no texts. An agent writes the texts by the skill, a judge reads them. The skill has a judge of its own that works by the same checks; the verifier counts votes.

```bash
export HARBOR_TELEMETRY=off PYTHONPATH=$PWD/evals/harness
harbor run -p evals/tasks -a writer:Writer -m opus --ak skill=skills/diff-guide --verifier verifier:Verifier -n 4 -k 2 -o /tmp/guide-jobs -y
harbor run -p evals/tasks -a oracle --verifier verifier:Verifier -n 2 -o /tmp/guide-jobs -y
```

The second command grades the texts in `solution/` of every task and has to pass.

The writer and the judge run `claude -p` on the host under its login, in a copy of the repository taken out of the container. No token enters a container. `harness/bb` stands in for `bb diff-guide` and keeps the texts in a file.

A trial passes when all of this is true:

- **Complete**: every route has a title and a text, every file has a note, and there is an overview.
- **Language** ([language.md](../skills/diff-guide/checks/language.md)): three votes of the judge per text. No text of a route fails unanimously, and at most one fails by two votes of three.
- **True** ([facts.md](../skills/diff-guide/checks/facts.md)): no statement contradicts the code. A defect counts when a second reader confirms it.
- **New things are told as new** ([novelty.md](../skills/diff-guide/checks/novelty.md)): a flag, a field or a setting of this diff is not told as if it had been there before, and the one that the other files are built on is told at all.

`verifier/report.json` of a trial has the verdict on every text with the quote and the reason. `prepayment` is the holdout: a change of the skill is not fitted to it.
