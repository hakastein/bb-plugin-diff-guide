---
name: diff-guide
description: Get a guide to the diff of a branch in bb's side panel, where the task is split into pieces of work and every changed file says what was done in it and why. Use when the user asks for a guide to a diff, wants a guide updated after code changes, or asks to show an earlier guide. The guide explains the changes; it is not a code review.
---

# Diff guide

**A fresh agent writes the guide from the diff and the task.** You start it and pass on its answer, without questions to the user on the way.

1. **Find the worktree and the base.** The worktree is the checkout this chat has been changing, otherwise the current directory. The base is the target branch of the open pull request; without one, the branch the work was forked from. Use the remote-tracking name (`origin/main`) when there is a remote.
2. **Look for a guide of this worktree** that is not merged in `bb diff-guide list`. When there is one, it gets updated.
3. **Start one agent** with an empty context and wait for its answer. Its whole brief is this text with the blanks filled in; what this chat knows about the code stays in this chat:

   ```text
   Write a guide that walks a programmer through the code of a branch. You are the author: follow <absolute path of this directory>/author.md.
   Worktree: <path>
   Base: <ref>
   Guide to update: <id, or "none">
   Task: <the user's own words about the task, and the issue or its link>
   Language of the texts: <the language of this chat>
   Wishes for the guide: <what the user asked for, or "none">
   ```

4. **Answer with the link** the agent returned, on a line of its own and outside of code: `::diff-guide{id="1a2b3c4d"}`. Add the worktree, the base, the number of lines and routes and, for an update, what changed.

**To show an earlier guide**, find it in `bb diff-guide list` and answer with its link. The link opens read and merged guides too; the tab hides them.
