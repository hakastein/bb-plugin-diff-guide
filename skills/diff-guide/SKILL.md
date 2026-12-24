---
name: diff-guide
description: Write a guide that leads the user through a branch's diff in bb's side panel before a pull request. Use when the user asks for a guide to a diff or to tests written before the code, wants a guide updated after code changes, or asks to show an earlier guide.
---

# Diff guide

The user reviews the diff; you write the **guide**: in what order to read it and what is where. A guide is an overview and **routes**. A route is an ordered list of **steps** on one topic, a step is one or more pieces of the diff read together. Every changed line belongs to at least one step.

Go from the request to a published guide without questions. Name your choice of worktree and base in the final answer; one command changes them.

**A fresh subagent reads the diff and writes the guide**, a new one as well as an update. It sees the code the way the user will: from the diff, without the memory of writing it. The agent of the chat finds the work (section 1), briefs the subagent and hands the guide over (section 6). The subagent does sections 2 to 5, or "Updating a guide", by itself. An earlier guide is shown without a subagent.

`bb diff-guide --help` and `bb diff-guide <command> --help` describe the commands, the notation of pieces and the limits.

## 1. Find the work

- **Worktree**: the checkout this chat has been changing. It can differ from the current directory; pass it as `--worktree`. A chat without changes means the current directory.
- **Base**: the target branch of the open pull request; without one, the branch the work was forked from, usually the default branch. Use the remote-tracking name (`origin/main`) when there is a remote; in a fork, the remote the pull request goes to.
- **Earlier guide**: when `bb diff-guide list` has an unmerged guide for this worktree, update it (see below) unless the user wants another kind of guide.

### Brief the subagent

Start it with an empty context, not as a fork of the chat, and wait for its answer. The brief holds:

- the path of this file, and that the subagent is the one who writes the guide by sections 2 to 5, or updates it by "Updating a guide";
- the worktree and the base, or the id of the guide to update;
- the language of the chat and what the user asked for in their own words;
- decisions of the user that the diff does not show, each with its reason. Leave out your account of the code and your idea of the routes: the subagent takes them from the diff.

It answers with the id of the published guide, its routes with their sizes, what changed in an updated guide, and the defects it noticed.

## 2. Read the whole diff

The diff is everything since the fork from the base: commits, uncommitted edits and untracked files. Read all of it, and the unchanged code around it where a change makes no sense alone.

You are done when you can say for each changed file which behaviour it serves.

## 3. Plan the routes

Write the list of routes with their files before running commands.

- **Group by behaviour.** A route follows one behaviour through every file it touches: "Requesting a reset" rather than "Controllers". Unrelated concerns get separate routes.
- **Main route first**: the behaviour the branch exists for. Then the rest by importance. When nothing stands out, start with what the other routes build on.
- **Inside a route, follow the call from the entry point**: the command, the endpoint or the button, then what it calls. Types, schemas, settings and a helper with several callers go right before the first step that uses them. Of several entry points take the one people meet most; another one gets a short route of its own.
- **A step is one idea on one screen**, about 50 lines. Split a longer file at its functions. Pieces from different files share a step when one cannot be understood without the other. Code that only passes a value along through several files is one step with all its pieces.
- **A route is one sitting**: aim at 200 changed lines, 400 is the limit. Split a longer one where its topic splits, or else at the border between two parts of the system, such as the screen and the server, and put the halves next to each other.
- **Tests follow the code they check**, in the same route. Put them first when they state the rules of a behaviour more briefly than the code does. When they would push the route over the limit, give them a route of their own right after it. A test of several routes goes to the last of them.
- **Mechanical changes** go to the single `mechanical` route: import edits in existing files, renames, lock files, generated code, formatting. The imports of a new file stay with its first step. Code that decides anything goes to a main route, however short.
- **Repeat code only when a step makes no sense without it**, and say in the note where it was shown before.

## 4. Write the texts

Write in the language of the chat. Describe the code and leave the judgement to the reader: what it does and why it is so, with no verdict on its quality or on where to look for bugs. Reviewers who are handed findings look only there.

- **Overview**: what changes for those who use the code, then the decisions the diff does not explain by itself. Two to five sentences or bullets; the routes are listed next to it.
- **Titles** name what the code does, in words of the project.
- **A note** gives what the step's code cannot: the reason, a hidden connection, an outside constraint. Most steps need none.
- **A diagram** helps when three or more parts of the change call each other or pass data across files. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

## 5. Build and check

```bash
bb diff-guide create "Password reset" --worktree ~/work/shop --base origin/main --overview 'Adds password reset by email.'
bb diff-guide route create request "Requesting a reset"
bb diff-guide step create request "The endpoint" src/reset.ts:10-42 src/routes.ts:8 --note "Answers the same for unknown emails"
bb diff-guide route create rest "Mechanical changes" --kind mechanical
bb diff-guide node create request "Requesting a reset"
bb diff-guide node create mail "Mail queue"
bb diff-guide edge create request mail "reset link"
bb diff-guide unplaced
bb diff-guide publish
```

Quote overviews in single quotes: the shell runs backticks inside double ones. Take line numbers from the files as they are now. Blank lines and closing brackets count as changed lines, so the ranges of a new file follow one another without gaps: `1-42`, then `43-90`.

Commands work on the latest guide of the chat. When the chat has several guides in work, pass `--guide <id>` to every command.

`unplaced` prints what no step contains. Put each remainder where it belongs by meaning; sweeping it into the mechanical route hides code from the reader. The guide is ready when `unplaced` is empty and `publish` succeeds.

Then read `bb diff-guide show` as the reader would: each step makes sense from the overview and the steps before it. Publish again after a correction.

## 6. Hand over

The agent of the chat runs `bb diff-guide open <id>`: it opens the guide in the side panel. Answer in a few lines: the worktree and the base, how many lines and routes, and the route to start with. The review is the user's: when the subagent noticed defects, say how many and offer to list them after the user has read the guide.

## Tests written before the code

The diff holds tests and few or no implementations. The routes show the behaviour the tests describe:

- A route is one capability, a step is one rule with the tests that state it. Order the rules from the usual case to the edge cases and failures.
- Titles state the rule: "A used link is rejected", not "Test reset 3".
- Fixtures and fakes go right before the first test that uses them.
- The overview lists the behaviour that is covered. The diagram is left for the code to come.

## Updating a guide

The code changed after the guide was written, or the user asks for a different layout.

1. Run `bb diff-guide show --guide <id>` and read the diff again. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. Read the code of every edited step and correct its title, note and pieces where they no longer fit. A step without pieces has lost its code: delete it.
3. Place what `unplaced` prints, correct the overview, then `publish`. The reader's open tab offers to update; run `open` only when the user asks to see the guide. Answer with what changed in the guide.

Keep the ids and the order of routes that still fit: the reader is in the middle of them.

## Showing an earlier guide

The tab hides guides that are read or merged. Find the one the user means in `bb diff-guide list` and run `bb diff-guide open <id>`.
