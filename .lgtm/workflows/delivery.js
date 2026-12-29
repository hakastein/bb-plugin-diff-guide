"use strict";

const { Workflow, Step, Gate, limit, file } = require("lgtm");
const r = require("./roles");

const RESPEC = "RESPEC";

const withRespec = (gate, respec) =>
  respec ? gate.addOutcome(RESPEC, "the spec is wrong; the owner's remarks go to a new grilling with the architect") : gate;

const sentByQa = (task) => task.history.filter((h) => h.step === "review" || h.step === "qa").at(-1)?.step === "qa";
const needsTests = (task) => task.history.filter((h) => h.step === "design").at(-1)?.outcome === "TESTS";

const addRepoChecks = (b) => {
  b.addCommand("npm", ["run", "typecheck"]);
  b.addCommand("npm", ["test"]);
  b.addCommand("npm", ["run", "build"]);
};

const testing = (respec) => {
  const wf = new Workflow("tests");
  wf.addStep(
    "write-tests",
    new Step(
      r.testWriter
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("check-tests"));
          b.addAttachment(task.lastAnswer("development"));
          b.addAttachment(task.lastAnswer("root-cause"));
        })
        .addOutcome("DONE", "tests are committed and the new ones fail on their assertions")
        .addOutcome("NO_CHANGES", "existing tests already cover the behaviour; nothing is committed")
        .addOutcome("DESIGN_DOES_NOT_FIT", "the design contradicts the codebase or cannot be tested as written")
    )
  );
  wf.addStep(
    "check-tests",
    new Step(
      r.testReviewer
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("write-tests"));
        })
        .addOutcome("PASS", "no findings")
        .addOutcome("NEEDS_FIX", "at least one finding, BLOCKING or MINOR")
    )
  );
  wf.addStep(
    "tests-guide",
    new Step(
      r.guide
        .slot((b, task) => {
          b.addInstruction("The diff holds tests written before the code.");
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("write-tests"));
          b.addAttachment(task.lastAnswer("code-guide") || task.lastAnswer("tests-guide"));
        })
        .addOutcome("DONE", "the guide is published")
    )
  );
  wf.addStep(
    "tests-approval",
    withRespec(
      new Gate((b, task) => {
        b.addInstruction(
          "Put the diff-guide card into the message. Say which behaviour the tests lock in, which criteria remain for live UI/CLI QA, and every finding the test review left open with its severity, asking for a decision on each BLOCKING one. Pass the owner's remarks to the next agent word for word."
        );
        b.addAttachment(task.lastAnswer("tests-guide"));
        b.addAttachment(task.lastAnswer("grilling"));
        b.addAttachment(task.lastAnswer("design"));
        b.addAttachment(task.lastAnswer("write-tests"));
        b.addAttachment(task.lastAnswer("check-tests"));
      })
        .addOutcome("APPROVED", "the tests are right; write the code")
        .addOutcome("CHANGES_REQUESTED", "the owner's remarks go to the test writer")
        .addOutcome("REDESIGN", "the design is wrong and the spec holds; the remarks go to the architect")
        .addOutcome("ABANDONED", "drop the task"),
      respec
    )
  );
  ["approved", "mismatch", "redesign", "abandoned"].forEach((e) => wf.addExit(e));
  if (respec) wf.addExit("respec");
  wf.setStartStep("write-tests");
  wf.addTransition("write-tests", "check-tests", "DONE");
  wf.addTransition("write-tests", "approved", "NO_CHANGES");
  wf.addTransition("write-tests", "mismatch", "DESIGN_DOES_NOT_FIT");
  wf.addTransition("check-tests", "tests-guide", "PASS");
  wf.addTransition("check-tests", "write-tests", "NEEDS_FIX", limit(2));
  wf.addTransition("check-tests", "tests-guide", "NEEDS_FIX");
  wf.addTransition("tests-guide", "tests-approval", "DONE");
  wf.addTransition("tests-approval", "approved", "APPROVED");
  wf.addTransition("tests-approval", "write-tests", "CHANGES_REQUESTED");
  wf.addTransition("tests-approval", "redesign", "REDESIGN");
  if (respec) wf.addTransition("tests-approval", "respec", RESPEC);
  wf.addTransition("tests-approval", "abandoned", "ABANDONED");
  return wf;
};

const building = (testsStep) => {
  const wf = new Workflow("build");
  wf.addStep(
    "development",
    new Step(
      r.developer
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer(testsStep));
          b.addAttachment(task.lastAnswer("root-cause"));
          b.addAttachment(task.lastAnswer("ci"));
        })
        .addOutcome("DONE", "the task is implemented and typecheck, tests, and build pass")
        .addOutcome("TESTS_DO_NOT_FIT", "a test contradicts the design or cannot pass without a special case")
        .addOutcome("DESIGN_DOES_NOT_FIT", "the design contradicts the codebase or leaves a choice open")
    )
  );
  wf.addStep(
    "docs",
    new Step(
      r.writer
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("development"));
          b.addAttachment(task.lastAnswer("root-cause"));
        })
        .addOutcome("DONE", "the documents match the code, or none describes what changed")
    )
  );
  wf.addStep(
    "review",
    new Step(
      r.llamer
        .slot((b, task) => {
          addRepoChecks(b);
          b.addAttachment(task.answers("review"));
          b.addAttachment(task.lastAnswer("root-cause"));
        })
        .addOutcome("PASS", "LLaMer found nothing, checks pass, and no earlier finding is still open")
        .addOutcome("NEEDS_FIX", "LLaMer reported findings of any severity, checks failed, or an earlier finding is still open"),
      r.reviewer
        .slot((b, task) => {
          b.addInstruction("Assignment: pass: architecture, over the whole branch on every round");
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("root-cause"));
        })
        .as("architecture")
        .addOutcome("PASS", "no findings")
        .addOutcome("NEEDS_FIX", "at least one finding, BLOCKING or MINOR")
    )
  );
  wf.addStep(
    "qa",
    new Step(
      r.qa
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("qa"));
        })
        .addOutcome("PASS", "every acceptance criterion holds with evidence and no findings")
        .addOutcome("NEEDS_FIX", "a scenario failed or QA recorded findings")
    )
  );
  wf.addStep(
    "root-cause",
    new Step(
      r.rootCauseAnalyst
        .slot((b, task) => {
          b.addInstruction(file("root-cause.md"));
          b.addInstruction(
            "Judge every finding of the step that sent the task here, the latest of `review` and `qa`, whatever its severity, and every `# still open` line. Being small, or about names, structure, wording or comments, is no reason to drop one. Write a severity next to each finding you keep, `BLOCKING` or `MINOR`. LLaMer's `major` and `critical` are `BLOCKING`, its `minor` is `MINOR`. One of QA is `BLOCKING` when a criterion fails, a result is wrong or lost, or something that worked breaks."
          );
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("development"));
          b.addAttachment(task.answers("review"));
          b.addAttachment(task.lastAnswer("qa"));
          b.addAttachment(task.answers("root-cause"));
        })
        .addOutcome("PASS", "every finding is dropped")
        .addOutcome("FIX", "mistakes in a sound structure; fix them in code")
        .addOutcome("FIX_TESTS", "mistakes in a sound structure, some of them in tests; fix the tests first")
        .addOutcome("REDESIGN", "the structure is the source; the architect designs again")
        .addOutcome("NEEDS_DECISION", "the source is outside what the agents may change, or a finding is not settled; the owner decides")
    )
  );
  wf.addStep(
    "open-findings",
    new Step(
      r.rootCauseAnalyst
        .slot((b, task) => {
          b.addInstruction(
            "Assignment: open findings. The rounds of fixes ran out, and what `root-cause` keeps in its latest round is still in the code. Its verdicts and severities stand: read the code only for a finding that has no severity yet. Your answer is the list of these findings, the most severe first, each with its severity and `file:line`."
          );
          b.addAttachment(task.answers("root-cause"));
          b.addAttachment(task.answers("review"));
          b.addAttachment(task.answers("qa"));
        })
        .addOutcome("MINOR_ONLY", "every finding left is MINOR; the task goes on")
        .addOutcome("NEEDS_DECISION", "a BLOCKING finding is left; the owner decides")
    )
  );
  ["verified", "retest", "redesign", "stuck"].forEach((e) => wf.addExit(e));
  wf.addTransition("review", "qa", (res) => res.all("PASS"), "PASS");
  wf.addTransition("review", "root-cause", (res) => res.any("NEEDS_FIX"), "NEEDS_FIX");
  wf.addTransition("qa", "verified", "PASS");
  wf.addTransition("qa", "root-cause", "NEEDS_FIX");
  wf.addTransition("root-cause", "verified", "PASS", sentByQa);
  wf.addTransition("root-cause", "qa", "PASS", limit(3));
  wf.addTransition("root-cause", "stuck", "PASS");
  wf.addTransition("root-cause", "development", "FIX", limit(3));
  wf.addTransition("root-cause", "open-findings", "FIX");
  wf.addTransition("root-cause", "retest", "FIX_TESTS", limit(2));
  wf.addTransition("root-cause", "open-findings", "FIX_TESTS");
  wf.addTransition("root-cause", "redesign", "REDESIGN", limit(1));
  wf.addTransition("root-cause", "open-findings", "REDESIGN");
  wf.addTransition("root-cause", "stuck", "NEEDS_DECISION");
  wf.addTransition("open-findings", "verified", "MINOR_ONLY", sentByQa);
  wf.addTransition("open-findings", "qa", "MINOR_ONLY", limit(3));
  wf.addTransition("open-findings", "stuck", "MINOR_ONLY");
  wf.addTransition("open-findings", "stuck", "NEEDS_DECISION");
  wf.setStartStep("development");
  wf.addTransition("development", "docs", "DONE");
  wf.addTransition("development", "retest", "TESTS_DO_NOT_FIT", limit(1));
  wf.addTransition("development", "stuck", "TESTS_DO_NOT_FIT");
  wf.addTransition("development", "redesign", "DESIGN_DOES_NOT_FIT", limit(1));
  wf.addTransition("development", "stuck", "DESIGN_DOES_NOT_FIT");
  wf.addTransition("docs", "review", "DONE");
  return wf;
};

const releasing = (respec) => {
  const wf = new Workflow("release");
  wf.addStep(
    "ci",
    new Step(
      r.ci
        .slot((b, task) => {
          b.addInstruction(file("minor-fix.md"));
          addRepoChecks(b);
          b.addAttachment(task.lastAnswer("prepare"));
        })
        .addOutcome("PASS", "typecheck, tests, and build pass, PR is open, and the branch merges cleanly")
        .addOutcome("MINOR_FIX", "checks failed with a minor fix that leaves tests and contract unchanged")
        .addOutcome("FAIL", "checks failed and the code needs a fix")
        .addOutcome("CONFLICT", "the branch conflicts with origin/main")
    )
  );
  wf.addStep(
    "minor-fix",
    new Step(
      r.developer
        .slot((b, task) => {
          b.clearHelpers();
          b.addInstruction(file("minor-fix.md"));
          b.addAttachment(task.lastAnswer("ci"));
        })
        .addOutcome("DONE", "minor fix applied and committed locally")
        .addOutcome("NEEDS_FIX", "the fix exceeds minor scope")
    )
  );
  wf.addStep(
    "code-guide",
    new Step(
      r.guide
        .slot((b, task) => {
          b.addInstruction("The diff holds the whole change. Update the guide from tests-guide when present.");
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("development"));
          b.addAttachment(task.lastAnswer("docs"));
          b.addAttachment(task.answers("root-cause"));
          b.addAttachment(task.lastAnswer("code-guide") || task.lastAnswer("tests-guide"));
        })
        .addOutcome("DONE", "the guide is published")
    )
  );
  wf.addStep(
    "code-review",
    withRespec(
      new Gate((b, task) => {
        b.addInstruction(file("minor-fix.md"));
        b.addInstruction(
          "Put the diff-guide card and pull request link into the message. Summarize QA evidence (including browser checks for UI), any tests changed since approval, and what review left unfixed. Pass the owner's remarks to the next agent word for word."
        );
        b.addAttachment(task.lastAnswer("code-guide"));
        b.addAttachment(task.lastAnswer("ci"));
        b.addAttachment(task.lastAnswer("development"));
        b.addAttachment(task.answers("write-tests"));
        b.addAttachment(task.answers("review"));
        b.addAttachment(task.lastAnswer("qa"));
        b.addAttachment(task.answers("root-cause"));
        b.addAttachment(task.lastAnswer("open-findings"));
      })
        .addOutcome("ACCEPTED", "the owner accepts the change; squash-merge into main")
        .addOutcome("MINOR_FIX", "apply a minor fix and re-run checks")
        .addOutcome("NEEDS_FIX", "the owner's remarks go to development")
        .addOutcome("FIX_TESTS", "the owner's remarks go to the test writer")
        .addOutcome("REDESIGN", "the code is built the wrong way and the spec holds; the remarks go to the architect")
        .addOutcome("ABANDONED", "drop the task"),
      respec
    )
  );
  wf.addStep(
    "merge",
    new Step(
      r.gitOps
        .slot((b, task) => {
          b.addInstruction(
            "Squash-merge the pull request into `main` (`gh pr merge --squash --delete-branch`), update local `main` (`git pull --ff-only` in the main checkout if clean), and run `npm run typecheck && npm test && npm run build` on `main`. When `main` moved and conflicts arise, report CONFLICT."
          );
          b.addAttachment(task.lastAnswer("ci"));
        })
        .addOutcome("MERGED", "the pull request is squash-merged and main passes checks")
        .addOutcome("CONFLICT", "main moved and the branch conflicts with it")
    )
  );
  ["landed", "rework", "retest", "redesign", "stuck", "abandoned"].forEach((e) => wf.addExit(e));
  if (respec) wf.addExit("respec");
  wf.setStartStep("ci");
  wf.addTransition("ci", "code-guide", "PASS");
  wf.addTransition("ci", "minor-fix", "MINOR_FIX", limit(2));
  wf.addTransition("ci", "stuck", "MINOR_FIX");
  wf.addTransition("ci", "rework", "FAIL", limit(1));
  wf.addTransition("ci", "stuck", "FAIL");
  wf.addTransition("ci", "rework", "CONFLICT", limit(2));
  wf.addTransition("ci", "stuck", "CONFLICT");
  wf.addTransition("minor-fix", "ci", "DONE");
  wf.addTransition("minor-fix", "rework", "NEEDS_FIX");
  wf.addTransition("code-guide", "code-review", "DONE");
  wf.addTransition("code-review", "merge", "ACCEPTED");
  wf.addTransition("code-review", "minor-fix", "MINOR_FIX");
  wf.addTransition("code-review", "rework", "NEEDS_FIX");
  wf.addTransition("code-review", "retest", "FIX_TESTS");
  wf.addTransition("code-review", "redesign", "REDESIGN");
  if (respec) wf.addTransition("code-review", "respec", RESPEC);
  wf.addTransition("code-review", "abandoned", "ABANDONED");
  wf.addTransition("merge", "landed", "MERGED");
  wf.addTransition("merge", "ci", "CONFLICT", limit(2));
  wf.addTransition("merge", "stuck", "CONFLICT");
  return wf;
};

const cleanup = (meaning, { reinstallPlugin = false } = {}) =>
  new Step(
    r.gitOps
      .slot((b, task) => {
        b.addInstruction(file("cleanup.md"));
        if (reinstallPlugin) {
          b.addInstruction(
            `After removing the worktree, run \`bb plugin install "${task.repo}"\` from the main checkout so bb runs the freshly built plugin from \`main\` rather than a removed worktree, and record the result in your answer.`
          );
        } else {
          b.addInstruction(
            `If \`bb plugin list\` shows \`diff-guide\` pointing at the removed worktree, reinstall it from "${task.repo}" with \`bb plugin install "${task.repo}"\` and note it in your answer.`
          );
        }
      })
      .addOutcome("DONE", meaning)
  );

const addDesignReview = (wf) => {
  wf.addStep(
    "design-review",
    new Step(
      r.reviewer
        .slot((b, task) => {
          b.addInstruction("Assignment: pass: design");
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
        })
        .as("design")
        .addOutcome("PASS", "module boundaries, dependency DAG, encapsulation, state ownership and scale hold")
        .addOutcome("NEEDS_FIX", "at least one architectural or maintainability finding in the design")
    )
  );
  wf.addTransition("design", "design-review", "TESTS");
  wf.addTransition("design", "design-review", "NO_TESTS");
  wf.addTransition("design-review", "tests", "PASS", needsTests);
  wf.addTransition("design-review", "build", "PASS", "PASS (no new tests)");
  wf.addTransition("design-review", "design", "NEEDS_FIX", limit(3));
  wf.addTransition("design-review", "stuck", "NEEDS_FIX");
};

const addDelivery = (wf, { respec = null } = {}) => {
  wf.setWorktree(".worktrees/{id}");
  wf.addStep(
    "prepare",
    new Step(
      r.gitOps
        .slot((b) => {
          b.addInstruction(file("prepare.md"));
          b.addInstruction(
            "Always fetch `origin` first and cut the new kebab-case task branch from fresh `origin/main` (never from another feature branch). Ensure `.worktrees/` stays listed in `.git/info/exclude`."
          );
        })
        .addOutcome("DONE", "task branch and worktree are ready from fresh origin/main")
    )
  );
  wf.addStep(
    "design",
    new Step(
      r.architect
        .slot((b, task) => {
          b.resume(r.architect);
          b.addLaunchInstruction(
            "When `resume` is `new`, start this agent as a bb child thread (or resumable subagent) so later `design` rounds can continue it; when `resume` names a prior brief, continue that kept agent with `bb thread tell` / resume."
          );
          b.addInstruction(
            "Design within `main`'s architecture and name the test layer for each acceptance criterion. Work that belongs to a neighbouring ticket stays there, and `main` must work after this ticket alone."
          );
          b.addAttachment(task.lastAnswer("grilling"));
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("design-review"));
          b.addAttachment(task.lastAnswer("write-tests"));
          b.addAttachment(task.lastAnswer("development"));
          b.addAttachment(task.answers("root-cause"));
        })
        .addOutcome("TESTS", "the design is ready and names behaviour that needs new or changed tests")
        .addOutcome("NO_TESTS", "the design is ready and changes no behaviour a test can observe")
        .addOutcome("NEEDS_DECISION", "the owner has to choose, or the task contradicts the code")
    )
  );
  wf.addStep(
    "design-decision",
    withRespec(
      new Gate((b, task) => {
        b.addInstruction("Bring all open questions of the design in one message, each option with its code and its cost.");
        b.addAttachment(task.lastAnswer("grilling"));
        b.addAttachment(task.lastAnswer("design"));
      })
        .addOutcome("DECIDED", "the owner's decisions go to the architect")
        .addOutcome("ABANDONED", "drop the task"),
      respec
    )
  );
  wf.addStep("tests", testing(respec));
  wf.addStep("build", building("write-tests"));
  wf.addStep("release", releasing(respec));
  wf.addStep(
    "stuck",
    withRespec(
      new Gate((b, task) => {
        b.addInstruction(
          "The task cannot go on by itself: a finding needs a decision, or a limit ran out. Say which, what every round tried, and where the findings come from by the latest root cause."
        );
        b.addAttachment(task.lastAnswer("grilling"));
        b.addAttachment(task.lastAnswer("design"));
        b.addAttachment(task.answers("design-review"));
        b.addAttachment(task.answers("development"));
        b.addAttachment(task.answers("root-cause"));
        b.addAttachment(task.lastAnswer("open-findings"));
        b.addAttachment(task.lastAnswer("ci"));
        b.addAttachment(task.lastAnswer("merge"));
      })
        .addOutcome("RETRY", "back to development with the owner's decision")
        .addOutcome("RETEST", "back to the test writer with the owner's decision")
        .addOutcome("REDESIGN", "back to the architect with the owner's decision")
        .addOutcome("ACCEPT", "the code is accepted as it is; go on to CI and the code guide")
        .addOutcome("ABANDONED", "drop the task"),
      respec
    )
  );
  wf.addStep("cleanup", cleanup("worktree cleaned up and bb plugin refreshed from main", { reinstallPlugin: true }));
  wf.addStep("cleanup-abandoned", cleanup("worktree cleaned up for the abandoned task"));
  wf.addExit("done");
  wf.addExit("abandoned");

  wf.addTransition("prepare", "design", "DONE");
  addDesignReview(wf);
  wf.addTransition("design", "design-decision", "NEEDS_DECISION");
  wf.addTransition("design-decision", "design", "DECIDED");
  wf.addTransition("design-decision", "cleanup-abandoned", "ABANDONED");
  wf.addTransition("tests", "build", "approved");
  wf.addTransition("tests", "design", "mismatch", limit(1));
  wf.addTransition("tests", "stuck", "mismatch");
  wf.addTransition("tests", "design", "redesign");
  wf.addTransition("tests", "cleanup-abandoned", "abandoned");
  wf.addTransition("build", "release", "verified");
  wf.addTransition("build", "tests", "retest");
  wf.addTransition("build", "design", "redesign");
  wf.addTransition("build", "stuck", "stuck");
  wf.addTransition("release", "cleanup", "landed");
  wf.addTransition("release", "build", "rework");
  wf.addTransition("release", "tests", "retest");
  wf.addTransition("release", "design", "redesign");
  wf.addTransition("release", "stuck", "stuck");
  wf.addTransition("release", "cleanup-abandoned", "abandoned");
  wf.addTransition("stuck", "build", "RETRY");
  wf.addTransition("stuck", "tests", "RETEST");
  wf.addTransition("stuck", "design", "REDESIGN");
  wf.addTransition("stuck", "release", "ACCEPT");
  wf.addTransition("stuck", "cleanup-abandoned", "ABANDONED");
  wf.addTransition("cleanup", "done", "DONE");
  wf.addTransition("cleanup-abandoned", "abandoned", "DONE");
  if (respec) {
    wf.addTransition("design-decision", respec, RESPEC);
    wf.addTransition("tests", respec, "respec");
    wf.addTransition("release", respec, "respec");
    wf.addTransition("stuck", respec, RESPEC);
  }
};

module.exports = { addDelivery, addDesignReview, building, cleanup, addRepoChecks };
