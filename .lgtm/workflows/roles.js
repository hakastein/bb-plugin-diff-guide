"use strict";

const { Role, file } = require("lgtm");

const gitOps = new Role("git-ops", (b) => {
  b.addInstruction("Perform the repository git and worktree operation described below.");
});

const architect = new Role("architect", (b) => {
  b.addInstruction(file("architect.md"));
  b.addInstruction(
    "This repository is the public bb plugin `bb-plugin-diff-guide` (TypeScript, React, Drizzle SQLite, Vitest). For UI changes (`src/tab/`, `components/`, `app.tsx`), follow bb's git-diff UI conventions and reuse existing interaction patterns instead of inventing extra controls. Keep public-repo hygiene: no internal company names, private tracker keys, or local home paths."
  );
  b.addSkill("software-design");
  b.addSkill("test-design");
  b.addSkill("domain-naming");
  b.addSkill("codebase-design");
  b.addSkill("owner-engineering-defaults");
  b.addSkill("useful-tests");
});

const tracker = new Role("tracker", (b) => {
  b.addInstruction(
    "Bring the GitHub issues of `hakastein/bb-plugin-diff-guide` in line with what the owner approved. Change only the issues the brief names."
  );
});

const testWriter = new Role("test-writer", (b) => {
  b.addInstruction(file("test-writer.md"));
  b.addInstruction(
    "Cover each acceptance criterion with the fewest cases that would catch it broken, at the layer that owns the rule (`tests/domain`, `tests/application`, `tests/infrastructure`, `tests/cli`, `tests/tab`, `tests/plugin.test.ts`). When TypeScript fails to compile because a new symbol does not exist yet, commit minimal typed stubs alongside the tests so every new test fails on its assertion. Name the test level, covered criterion, and any criterion left to live UI/CLI QA."
  );
  b.addSkill("test-design");
  b.addSkill("domain-naming");
  b.addSkill("tdd");
  b.addSkill("useful-tests");
});

const testReviewer = new Role("test-reviewer", (b) => {
  b.addInstruction(file("reviewer.md"));
  b.addInstruction(
    "Assignment: pass: tests. The production code is not written yet: new tests fail on their assertions, and minimal typed stubs belong to the test commits. Run the new tests and confirm each fails for the reason it names. A duplicate case, a test above the level `test-design` sets for its rule, or an acceptance criterion with neither a test nor a reason is BLOCKING."
  );
  b.addSkill("test-design");
  b.addSkill("useful-tests");
});

const guide = new Role("guide", (b) => {
  b.addInstruction(
    "Write or update the diff guide of Worktree against `origin/main` in Russian by following `skills/diff-guide/SKILL.md` (launch a fresh author subagent per `author.md`). Update the guide named in the latest `guide` answer in Attachments; create one when there is none."
  );
  b.addInstruction(
    "Answer with the guide card `::diff-guide{id=\"...\"}`, routes and their sizes, and what changed since the previous version."
  );
  b.addSkill("diff-guide");
});

const developer = new Role("developer", (b) => {
  b.addInstruction(file("developer.md"));
  b.addInstruction(
    "Run `npm run typecheck`, `npm test`, and `npm run build` (`bb plugin build`) before reporting DONE. If `src/infrastructure/persistence/schema.ts` changed, generate the Drizzle migration with `npm run migration -- --name <what_changes>`. When changing plugin SDK wiring (`host.ts`, `server.ts`, `app.tsx`), follow bb's `bb-plugin-authoring` skill. Documentation (`README.md`, `docs/`) is updated at the `docs` step; code comments are yours."
  );
  b.addSkill("software-design");
  b.addSkill("domain-naming");
  b.addSkill("owner-engineering-defaults");
  b.addSkill("writing-code-comments");
});

const writer = new Role("writer", (b) => {
  b.addInstruction(file("writer.md"));
  b.addInstruction(
    "Keep `README.md`, `docs/`, and (when the task asks for it) `skills/diff-guide/` in line with the code. This is a public open-source repository: all repo docs and skill files are in English, describing only the current state, with zero internal company names, private tracker keys, or local paths."
  );
  b.addSkill("domain-naming");
  b.addSkill("writing-for-agents");
  b.addSkill("writing-code-comments");
});

const reviewer = new Role("reviewer", (b) => {
  b.addInstruction(file("reviewer.md"));
  b.addSkill("software-design");
  b.addSkill("test-design");
  b.addSkill("domain-naming");
});

const llamer = new Role("llamer", (b, task) => {
  b.addInstruction(
    `Run LLaMer once, in Worktree, and report its result; judging and fixing the findings is the work of other steps. Fetch the remote first. Command: llamer --config "${task.repo}/.lgtm/llamer.json" --head HEAD <range> --task "${task.taskFile}"`
  );
  b.addInstruction(
    "The range is what no round has read yet. With no earlier LLaMer answer in Attachments it is `--exclude origin/main`. With one it is `--base <head of the latest LLaMer answer>`, or the first form when `main` was merged into the task branch after that head."
  );
  b.addInstruction(
    "With an earlier `root-cause` answer in Attachments, read the code at HEAD yourself at the place of each finding that answer sent to a fix. Append any that is still present to your answer after the YAML output, as a YAML comment line `# still open: <finding>`. Append the reviewed head as `# head: <sha>`."
  );
  b.addInstruction(
    "Also inspect the attached `npm` check outputs (`typecheck`, `test`, `build`) and check public-repo hygiene (no internal company names, private tracker keys, local paths, or leftover `.mock/` / `.playwright-cli/` files). If any check failed or a hygiene issue is present, append `# still open: <issue>`."
  );
  b.addInstruction(
    "Send stdout and stderr to two files in a new temporary directory. Keep the one process running and wait for it with the longest wait your tool allows; its log grows in the stderr file. Your answer is the stdout file with the appended lines: pass it as --file and the stderr file as --attach."
  );
  b.addInstruction(
    "The outcome is the first that holds:\n1. NEEDS_FIX: `findings` holds one of severity `major` or `critical`, or a `# still open:` line was appended.\n2. CANNOT: `ok` is false or `gaps` is not empty; the failure or the gaps are the reason.\n3. NEEDS_FIX: `findings` holds a `minor` one.\n4. PASS: none of these."
  );
  b.addLaunchInstruction(
    "Start this agent outside a sandbox (full access, network): llamer starts agent processes with a sandbox of their own, writes .llamer/ in the worktree, and `lgtm task report` writes the LGTM database."
  );
  b.addSkill("llamer");
});

const qa = new Role("qa", (b) => {
  b.addInstruction(file("qa.md"));
  b.addInstruction(
    "Verify every acceptance criterion on the real plugin: run `bb diff-guide` CLI commands for CLI/domain changes, and verify rendered screens, states, and interactions in a real browser with `playwright-cli` when `src/tab/`, `components/`, or `app.tsx` changed. Attach screenshots or command outputs with `--attach`. Leave the working tree clean."
  );
});

const rootCauseAnalyst = new Role("root-cause-analyst", (b) => {
  b.addSkill("software-design");
  b.addSkill("test-design");
  b.addSkill("codebase-design");
  b.addSkill("owner-engineering-defaults");
});

const ci = new Role("ci", (b) => {
  b.addInstruction(file("ci.md"));
  b.addInstruction(
    "Inspect the attached command outputs (`npm run typecheck`, `npm test`, `npm run build`), check formatting and untracked leftovers (`.mock/`, `.playwright-cli/`, `.llamer/`), verify zero conflicts with `origin/main`, push the branch, and open or update an English PR targeting `main` (closing the issue with `Closes #<n>` when applicable)."
  );
  b.addSkill("delivering-merge-requests");
  b.addSkill("writing-mr-descriptions");
});

module.exports = {
  gitOps,
  architect,
  tracker,
  testWriter,
  testReviewer,
  guide,
  developer,
  writer,
  reviewer,
  llamer,
  qa,
  rootCauseAnalyst,
  ci,
};
