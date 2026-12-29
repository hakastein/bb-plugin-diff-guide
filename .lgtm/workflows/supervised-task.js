"use strict";

const { Workflow } = require("lgtm");
const { addDelivery } = require("./delivery");

exports.description =
  "One ticket under the owner's control: design, design review, tests reviewed via diff-guide, code, docs, LLaMer review, live QA, checks, final diff-guide code review, and squash merge";

exports.workflow = () => {
  const wf = new Workflow("supervised-task");
  addDelivery(wf);
  wf.setStartStep("prepare");
  return wf;
};
