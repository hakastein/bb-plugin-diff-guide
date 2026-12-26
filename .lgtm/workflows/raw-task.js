"use strict";

const { Workflow, Step, Gate } = require("lgtm");
const r = require("./roles");
const { addDelivery, cleanup } = require("./delivery");

exports.description =
  "For a raw ticket not grilled yet: interactive architect grilling in a visible bb child thread, spec approval, GitHub issue update, then supervised-task delivery";

exports.workflow = () => {
  const wf = new Workflow("raw-task");
  wf.addStep(
    "grilling",
    new Step(
      r.architect
        .slot((b, task) => {
          b.resume(r.architect);
          b.setInteractive();
          b.addLaunchInstruction(
            "Start this agent as a visible bb child thread with `--parent-self --permission-mode auto --parent-notifications stuck` in the repo checkout, titled by the ticket, and give the owner its `@thread:` link. Continue it with `bb thread tell` here and at `design`."
          );
          b.addInstruction(
            "Grill the owner about the ticket by the skill `grilling` and write its spec. Fetch `origin/main` first and check open GitHub issues. Show each architectural or UI choice with `file:line`, options, cost, and recommendation, and agree on which behaviours get unit tests vs live UI/CLI QA. Report SPEC_READY once confirmed."
          );
          b.addSkill("grilling");
          b.addAttachment(`${task.repo}/.lgtm/interview.md`);
          b.addAttachment(task.answers("grilling"));
          b.addAttachment(task.lastAnswer("design"));
        })
        .addOutcome("SPEC_READY", "the owner confirmed the shared understanding and the issue texts are written")
        .addOutcome("DROPPED", "the owner decided in grilling that the ticket is not needed")
    )
  );
  wf.addStep(
    "spec-approval",
    new Gate((b, task) => {
      b.addInstruction("Bring the approved spec and any changes to other GitHub issues. Approval publishes them.");
      b.addAttachment(task.lastAnswer("grilling"));
    })
      .addOutcome("APPROVED", "publish the spec on GitHub")
      .addOutcome("CHANGES_REQUESTED", "the owner's remarks go back to grilling")
      .addOutcome("ABANDONED", "drop the task; GitHub stays as it is")
  );
  wf.addStep(
    "publish-spec",
    new Step(
      r.tracker
        .slot((b, task) => {
          b.addInstruction(
            `Apply the approved GitHub issue updates with \`gh\`, read each issue back to verify, and save this task's issue text to ${task.taskFile}.`
          );
          b.addAttachment(task.lastAnswer("grilling"));
        })
        .addOutcome("PUBLISHED", "GitHub holds the approved spec and this ticket goes on")
        .addOutcome("REPLACED", "GitHub holds the approved spec and this ticket is closed in favour of others")
    )
  );
  addDelivery(wf, { respec: "grilling" });
  wf.addStep("cleanup-replaced", cleanup("worktree cleaned up for the replaced ticket"));
  wf.addExit("replaced");
  wf.setStartStep("grilling");
  wf.addTransition("grilling", "spec-approval", "SPEC_READY");
  wf.addTransition("grilling", "cleanup-abandoned", "DROPPED");
  wf.addTransition("spec-approval", "publish-spec", "APPROVED");
  wf.addTransition("spec-approval", "grilling", "CHANGES_REQUESTED");
  wf.addTransition("spec-approval", "cleanup-abandoned", "ABANDONED");
  wf.addTransition("publish-spec", "prepare", "PUBLISHED");
  wf.addTransition("publish-spec", "cleanup-replaced", "REPLACED");
  wf.addTransition("cleanup-replaced", "replaced", "DONE");
  return wf;
};
