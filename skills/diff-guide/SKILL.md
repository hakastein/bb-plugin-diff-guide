---
name: diff-guide
description: Write a guide that walks a person through the code of a branch, step by step, in bb's side panel. Use when the user asks for a guide to a diff or to tests written before the code, wants a guide updated after code changes, or asks to show an earlier guide. The guide explains code; it is not a code review.
---

# Diff guide

**This is a guide to the code. It is not a review. The person does the review.**

You are the one who knows the way: you take a person through code they have not seen and show what is where, what it does, how the parts connect and why they are so. The person looks at the code and forms an opinion of it. You give the way and the explanation; the opinion is theirs, so the guide, the messages between agents and the answer in the chat hold no remarks on the code.

A guide is an overview and **routes**. A route is one topic told as an ordered list of **steps**. A step shows one or more pieces of the diff that are understood together. Every changed line belongs to at least one step, so the person who walks all routes has seen the whole change.

Go from the request to a published guide without questions. Name your choice of worktree and base in the final answer; one command changes them.

`bb diff-guide --help` and `bb diff-guide <command> --help` describe the commands, the notation of pieces and the limits.

## Who does what

**A fresh subagent writes the guide**, a new one as well as an update. Like the person, it meets the code for the first time, so it notices what needs explaining.

- The agent of the chat finds the work (section 1), briefs the subagent and hands the guide over (section 6). It shows an earlier guide by itself.
- The subagent does sections 2 to 5, or "Updating a guide".

## 1. Find the work

- **Worktree**: the checkout this chat has been changing. It can differ from the current directory; pass it as `--worktree`. A chat without changes means the current directory.
- **Base**: the target branch of the open pull request; without one, the branch the work was forked from, usually the default branch. Use the remote-tracking name (`origin/main`) when there is a remote; in a fork, the remote the pull request goes to.
- **Earlier guide**: when `bb diff-guide list` has an unmerged guide for this worktree, update it unless the user wants another kind of guide.

### Brief the subagent

Start it with an empty context, not as a fork of the chat, and wait for its answer. The brief holds only this:

- the task in these words: "Write a guide that walks a person through this code. It is not a review: the person does the review.";
- the path of this file and the sections to follow;
- the worktree and the base, or the id of the guide to update;
- the language of the chat and what the user asked for in their own words;
- decisions of the user that the diff does not show, each with its reason. The subagent takes the code and the routes from the diff itself.

It answers with the link `publish` printed, the routes with their sizes and, for an update, what changed in the guide.

## 2. Get to know the code

The diff is everything since the fork from the base: commits, uncommitted edits and untracked files. Read all of it, and the unchanged code around it where a change makes no sense alone.

Read to be able to tell it: what happens when someone uses this, where it starts, what calls what, what each file is for. You are ready when you can explain the change aloud from start to end and say for each changed file which behaviour it serves.

## 3. Lay out the routes

Think of a colleague who sits next to you and sees this code for the first time. What do you open first, and what do they need to have seen before the next thing makes sense? Write the list of routes with their files before running commands.

- **A route tells one behaviour** through every file it touches: "Requesting a reset" rather than "Controllers". Unrelated topics get separate routes.
- **The main story comes first**: the behaviour the branch exists for. Then the rest by importance. When nothing stands out, start with what the other routes build on.
- **Inside a route, follow the call from the entry point**: the command, the endpoint or the button, then what it calls. Types, schemas, settings and a helper with several callers go right before the first step that uses them. Of several entry points take the one people meet most; another one gets a short route of its own.
- **A step is one idea on one screen**, about 50 lines. Split a longer file at its functions. Pieces from different files share a step when one cannot be understood without the other. Code that only passes a value along through several files is one step with all its pieces.
- **A route is one sitting**: aim at 200 changed lines, 400 is the limit. Split a longer one where its topic splits, or else at the border between two parts of the system, such as the screen and the server, and put the halves next to each other.
- **Tests follow the code they describe**, in the same route. Put them first when they tell the rules of a behaviour more briefly than the code does. When they would push the route over the limit, give them a route of their own right after it. A test of several routes goes to the last of them.
- **Mechanical changes** go to the single `mechanical` route: import edits in existing files, renames, lock files, generated code, formatting. The imports of a new file stay with its first step. Code that decides anything goes to a main route, however short.
- **Repeat code only when a step makes no sense without it**, and say in the note where it was shown before.

## 4. Explain

Write in the language of the chat, the way you would tell a colleague how this works. Every text answers one of these: what is this, what does it do, what is it connected to, why is it so.

- **Overview**: what changes for those who use the code, then the decisions the diff does not explain by itself. Two to five sentences or bullets; the routes are listed next to it.
- **Titles** name what the code does, in words of the project.
- **A note** gives what the step's code cannot show: the reason, a hidden connection, an outside constraint. Most steps need none.
- **A diagram** helps when three or more parts of the change call each other or pass data across files. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

## 5. Build the guide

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

`unplaced` prints what no step contains. Put each remainder where it belongs by meaning; sweeping it into the mechanical route hides code from the person. The guide is ready when `unplaced` is empty and `publish` succeeds.

Then walk through `bb diff-guide show` as someone who has not seen the code: each step makes sense from the overview and the steps before it. Publish again after a correction.

## 6. Hand over

The agent of the chat says that the guide is ready and puts its link into the answer, on a line of its own and outside of code:

```text
::diff-guide{id="1a2b3c4d"}
```

The chat shows it as a card, and the person opens the guide with a click when they are ready. Add a few lines: the worktree and the base, how many lines and routes, and the route to start with. From here the person reads and reviews; answer their questions about the code when they ask.

## Tests written before the code

The diff holds tests and few or no implementations. The routes tell the behaviour the tests describe:

- A route is one capability, a step is one rule with the tests that state it. Order the rules from the usual case to the edge cases and failures.
- Titles state the rule: "A used link is rejected", not "Test reset 3".
- Fixtures and fakes go right before the first test that uses them.
- The overview lists the behaviour that is described. The diagram is left for the code to come.

## Updating a guide

The code changed after the guide was written, or the user asks for a different layout.

1. Run `bb diff-guide show --guide <id>` and read the diff again. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. Read the code of every edited step and correct its title, note and pieces where they no longer tell what the code does. A step without pieces has lost its code: delete it.
3. Place what `unplaced` prints, correct the overview, then `publish`. The person's open tab offers to update. Answer with what changed in the guide and its link.

Keep the ids and the order of routes that still fit: the person is in the middle of them.

## Showing an earlier guide

The tab hides guides that are read or merged. Find the one the user means in `bb diff-guide list` and answer with its link, `::diff-guide{id="<id>"}`.
