---
name: diff-guide
description: Get a guide to the diff of a branch in bb's side panel, where the task is split into pieces of work and every changed file says what was done in it and why. Use when the user asks for a guide to a diff or to tests written before the code, wants a guide updated after code changes, or asks to show an earlier guide. The guide explains the changes; it is not a code review.
---

# Diff guide

A guide walks a programmer through the code of a task. **A fresh agent writes it from the diff and the task**, a new guide as well as an update. You start that agent and pass on its answer.

1. **Find the worktree and the base.** The worktree is the checkout this chat has been changing, otherwise the current directory. The base is the target branch of the open pull request; without one, the branch the work was forked from. Use the remote-tracking name (`origin/main`) when there is a remote.
2. **Find an earlier guide** of this worktree that is not merged in `bb diff-guide list`. When there is one, the agent updates it.
3. **Start one agent** with an empty context and wait for its answer. Its brief is this text with the blanks filled in:

   ```text
   Write a guide that walks a programmer through the code of a branch. You are the author: follow <absolute path of this directory>/author.md.
   Worktree: <path>
   Base: <ref>
   Guide to update: <id, or "none">
   Task: <the user's own words about the task, and the issue or its link>
   Language of the texts: <the language of this chat>
   Wishes for the guide: <what the user asked for, or "none">
   ```

   The brief ends there. The author learns the code from the diff, as the reader will, so what this chat knows about the code stays in this chat.

4. **Answer with the link** the agent returned, on a line of its own and outside of code: `::diff-guide{id="1a2b3c4d"}`. The chat shows it as a card. Add the worktree, the base, the number of lines and routes and, for an update, what changed.

Go from the request to the link without questions.

**To show an earlier guide**, find it in `bb diff-guide list` and answer with its link. The tab hides guides that are read or merged; the link opens them.
