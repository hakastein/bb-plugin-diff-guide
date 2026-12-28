"use strict";

const { Workflow, Step, Gate, limit, file } = require("lgtm");
const r = require("./roles");
const { addRepoChecks, cleanup } = require("./delivery");

const sentByQa = (task) => task.history.filter((h) => h.step === "review" || h.step === "qa").at(-1)?.step === "qa";

exports.description =
  "One ticket on autopilot: design, tests, code, docs, LLaMer review, live QA, checks, and squash merge into main; the owner is asked only when stuck";

exports.workflow = () => {
  const build = new Workflow("build");
  build.addStep(
    "development",
    new Step(
      r.developer
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("tests"));
          b.addAttachment(task.lastAnswer("root-cause"));
          b.addAttachment(task.lastAnswer("ci"));
        })
        .addOutcome("DONE", "the task is implemented and typecheck, tests, and build pass")
        .addOutcome("TESTS_DO_NOT_FIT", "a test contradicts the design or cannot pass without a special case")
        .addOutcome("DESIGN_DOES_NOT_FIT", "the design contradicts the codebase or leaves a choice open")
    )
  );
  build.addStep(
    "docs",
    new Step(
      r.writer
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("development"));
          b.addAttachment(task.lastAnswer("root-cause"));
        })
        .addOutcome("DONE", "documents match the code, or none describes what changed")
    )
  );
  build.addStep(
    "review",
    new Step(
      r.llamer
        .slot((b, task) => {
          addRepoChecks(b);
          b.addAttachment(task.lastAnswer("review"));
          b.addAttachment(task.lastAnswer("root-cause"));
        })
        .addOutcome("PASS", "LLaMer found nothing, checks pass, and no earlier finding is still open")
        .addOutcome("NEEDS_FIX", "LLaMer reported findings of any severity, checks failed, or an earlier finding is still open")
    )
  );
  build.addStep(
    "qa",
    new Step(
      r.qa
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.answers("qa"));
        })
        .addOutcome("PASS", "all QA scenarios passed with no findings")
        .addOutcome("NEEDS_FIX", "a scenario failed or QA recorded findings")
    )
  );
  build.addStep(
    "root-cause",
    new Step(
      r.rootCauseAnalyst
        .slot((b, task) => {
          b.addInstruction(
            "Judge every finding of the step that sent the task here, the latest of `review` and `qa`, whatever its severity, and every `# still open` line. Being small, or about names, structure, wording or comments, is no reason to drop one. Write a severity next to each finding you keep: LLaMer's own; for one of QA, `major` or `critical` when a criterion fails, a result is wrong or lost, or something that worked breaks, otherwise `minor`."
          );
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
  build.addStep(
    "open-findings",
    new Step(
      r.rootCauseAnalyst
        .slot((b, task) => {
          b.addInstruction(
            "Assignment: open findings. The rounds of fixes ran out, and what the latest `root-cause` answer keeps is still in the code. Its verdicts and severities stand: read the code only for a finding that has no severity yet. Your answer is the list of these findings, the most severe first, each with its severity and `file:line`."
          );
          b.addAttachment(task.lastAnswer("root-cause"));
          b.addAttachment(task.answers("review"));
          b.addAttachment(task.lastAnswer("qa"));
        })
        .addOutcome("MINOR_ONLY", "every finding left is minor; the task goes on")
        .addOutcome("NEEDS_DECISION", "a major or critical finding is left; the owner decides")
    )
  );
  ["verified", "retest", "redesign", "stuck"].forEach((e) => build.addExit(e));
  build.setStartStep("development");
  build.addTransition("development", "docs", "DONE");
  build.addTransition("development", "retest", "TESTS_DO_NOT_FIT", limit(1));
  build.addTransition("development", "stuck", "TESTS_DO_NOT_FIT");
  build.addTransition("development", "redesign", "DESIGN_DOES_NOT_FIT", limit(1));
  build.addTransition("development", "stuck", "DESIGN_DOES_NOT_FIT");
  build.addTransition("docs", "review", "DONE");
  build.addTransition("review", "qa", "PASS");
  build.addTransition("review", "root-cause", "NEEDS_FIX");
  build.addTransition("qa", "verified", "PASS");
  build.addTransition("qa", "root-cause", "NEEDS_FIX");
  build.addTransition("root-cause", "verified", "PASS", sentByQa);
  build.addTransition("root-cause", "qa", "PASS", limit(3));
  build.addTransition("root-cause", "stuck", "PASS");
  build.addTransition("root-cause", "development", "FIX", limit(3));
  build.addTransition("root-cause", "open-findings", "FIX");
  build.addTransition("root-cause", "retest", "FIX_TESTS", limit(2));
  build.addTransition("root-cause", "open-findings", "FIX_TESTS");
  build.addTransition("root-cause", "redesign", "REDESIGN", limit(1));
  build.addTransition("root-cause", "open-findings", "REDESIGN");
  build.addTransition("root-cause", "stuck", "NEEDS_DECISION");
  build.addTransition("open-findings", "verified", "MINOR_ONLY", sentByQa);
  build.addTransition("open-findings", "qa", "MINOR_ONLY", limit(3));
  build.addTransition("open-findings", "stuck", "MINOR_ONLY");
  build.addTransition("open-findings", "stuck", "NEEDS_DECISION");

  const release = new Workflow("release");
  release.addStep(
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
  release.addStep(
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
  release.addStep(
    "merge",
    new Step(
      r.gitOps
        .slot((b, task) => {
          b.addInstruction(
            "Squash-merge the pull request into `main` (`gh pr merge --squash --delete-branch`), update local `main` if clean, and run `npm run typecheck && npm test && npm run build` on `main`. Report CONFLICT if `main` moved and conflicts arise."
          );
          b.addAttachment(task.lastAnswer("ci"));
        })
        .addOutcome("MERGED", "the pull request is squash-merged and main passes checks")
        .addOutcome("CONFLICT", "main moved and the branch conflicts with it")
    )
  );
  ["landed", "rework", "stuck"].forEach((e) => release.addExit(e));
  release.setStartStep("ci");
  release.addTransition("ci", "merge", "PASS");
  release.addTransition("ci", "minor-fix", "MINOR_FIX", limit(2));
  release.addTransition("ci", "stuck", "MINOR_FIX");
  release.addTransition("ci", "rework", "FAIL", limit(1));
  release.addTransition("ci", "stuck", "FAIL");
  release.addTransition("ci", "rework", "CONFLICT", limit(2));
  release.addTransition("ci", "stuck", "CONFLICT");
  release.addTransition("minor-fix", "ci", "DONE");
  release.addTransition("minor-fix", "rework", "NEEDS_FIX");
  release.addTransition("merge", "landed", "MERGED");
  release.addTransition("merge", "ci", "CONFLICT", limit(2));
  release.addTransition("merge", "stuck", "CONFLICT");

  const wf = new Workflow("task");
  wf.setWorktree(".worktrees/{id}");
  wf.addStep(
    "prepare",
    new Step(
      r.gitOps
        .slot((b) => {
          b.addInstruction(file("prepare.md"));
          b.addInstruction(
            "Always fetch `origin` first and cut the new kebab-case task branch from fresh `origin/main` (never from another feature branch)."
          );
        })
        .addOutcome("DONE", "task branch and worktree are ready")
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
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("tests"));
          b.addAttachment(task.lastAnswer("development"));
          b.addAttachment(task.answers("root-cause"));
        })
        .addOutcome("TESTS", "the design is ready and names behaviour that needs new or changed tests")
        .addOutcome("NO_TESTS", "the design is ready and changes no behaviour a test can observe")
        .addOutcome("NEEDS_DECISION", "the task does not fit the given architecture, contradicts the code, or is several tasks")
    )
  );
  wf.addStep(
    "tests",
    new Step(
      r.testWriter
        .slot((b, task) => {
          b.addAttachment(task.lastAnswer("design"));
          b.addAttachment(task.lastAnswer("development"));
          b.addAttachment(task.lastAnswer("root-cause"));
        })
        .addOutcome("DONE", "tests written and committed, or existing coverage confirmed")
        .addOutcome("DESIGN_DOES_NOT_FIT", "the design contradicts the codebase or cannot be tested as written")
    )
  );
  wf.addStep("build", build);
  wf.addStep("release", release);
  wf.addStep(
    "stuck",
    new Gate((b, task) => {
      b.addInstruction(
        "The task cannot go on by itself: a design question, a finding needing a decision, or an exhausted limit. Say which, what every round tried, and the latest root cause."
      );
      b.addAttachment(task.lastAnswer("design"));
      b.addAttachment(task.answers("development"));
      b.addAttachment(task.answers("root-cause"));
      b.addAttachment(task.lastAnswer("open-findings"));
      b.addAttachment(task.lastAnswer("ci"));
      b.addAttachment(task.lastAnswer("merge"));
    })
      .addOutcome("RETRY", "back to development with the owner's decision")
      .addOutcome("RETEST", "back to the test writer with the owner's decision")
      .addOutcome("REDESIGN", "back to the architect with the owner's decision")
      .addOutcome("ACCEPT", "the code is accepted as it is; go on to CI")
      .addOutcome("ABANDONED", "drop the task")
  );
  wf.addStep("cleanup", cleanup("worktree cleaned up and bb plugin refreshed from main", { reinstallPlugin: true }));
  wf.addStep("cleanup-abandoned", cleanup("worktree cleaned up for the abandoned task"));
  wf.addExit("done");
  wf.addExit("abandoned");
  wf.setStartStep("prepare");

  wf.addTransition("prepare", "design", "DONE");
  wf.addTransition("design", "tests", "TESTS");
  wf.addTransition("design", "build", "NO_TESTS");
  wf.addTransition("design", "stuck", "NEEDS_DECISION");
  wf.addTransition("tests", "build", "DONE");
  wf.addTransition("tests", "design", "DESIGN_DOES_NOT_FIT", limit(1));
  wf.addTransition("tests", "stuck", "DESIGN_DOES_NOT_FIT");
  wf.addTransition("build", "release", "verified");
  wf.addTransition("build", "tests", "retest");
  wf.addTransition("build", "design", "redesign");
  wf.addTransition("build", "stuck", "stuck");
  wf.addTransition("release", "cleanup", "landed");
  wf.addTransition("release", "build", "rework");
  wf.addTransition("release", "stuck", "stuck");
  wf.addTransition("stuck", "build", "RETRY");
  wf.addTransition("stuck", "tests", "RETEST");
  wf.addTransition("stuck", "design", "REDESIGN");
  wf.addTransition("stuck", "release", "ACCEPT");
  wf.addTransition("stuck", "cleanup-abandoned", "ABANDONED");
  wf.addTransition("cleanup", "done", "DONE");
  wf.addTransition("cleanup-abandoned", "abandoned", "DONE");

  return wf;
};
