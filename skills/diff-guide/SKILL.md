---
name: diff-guide
description: Write a guide that tells how a task became the code of a branch: which decisions were made and why these lines were changed, in bb's side panel. Use when the user asks for a guide to a diff or to tests written before the code, wants a guide updated after code changes, or asks to show an earlier guide. The guide explains the changes; it is not a code review.
---

# Diff guide

**A guide answers one question: how did the task become this code?**

The person knows the task. Any task can be solved in many ways, and the diff shows only the one that was taken. What the diff does not show is why: why these lines, what in the old code forced the edit, why it is done this way. These are the **decisions**, and the guide consists of them.

The guide is one page that leads from decision to decision and names under each one the files it changed. A click on a file opens all its changes in place. The person reads the decision, looks at the code and sees for themselves that the one follows from the other.

The person does the review. The guide, the messages between agents and the answer in the chat tell what was decided and why; the opinion of the code is the person's.

- The **overview** tells how the whole change is built: what did the main work, and what the old code could not do.
- A **route** is one decision with all the code changed for it.
- A **step** says which lines of the diff belong to the route. The card of the route adds them up by file. The titles and notes of steps are for the agent that updates the guide later; the person reads the card.

Every changed line belongs to at least one step, so the person who opens the files of all routes has seen the whole change.

Go from the request to a published guide without questions. Name your choice of worktree and base in the final answer; one command changes them.

`bb diff-guide --help` and `bb diff-guide <command> --help` describe the commands, the notation of pieces and the limits.

## Who does what

- **The agent of the chat** knows the decisions: it made them. It finds the work and collects the decisions (section 1), then checks the guide and hands it over (section 6). It shows an earlier guide by itself.
- **A fresh subagent** writes the guide, a new one as well as an update (sections 2 to 5, or "Updating a guide"). It meets the code for the first time, like the person, so it notices what needs explaining.

## 1. Find the work and collect the decisions

- **Worktree**: the checkout this chat has been changing. It can differ from the current directory; pass it as `--worktree`. A chat without changes means the current directory.
- **Base**: the target branch of the open pull request; without one, the branch the work was forked from, usually the default branch. Use the remote-tracking name (`origin/main`) when there is a remote; in a fork, the remote the pull request goes to.
- **Earlier guide**: when `bb diff-guide list` has an unmerged guide for this worktree, update it unless the user wants another kind of guide.

**Decisions**: go through the changed files and what was said about the work, and write down for each file why it was changed and why this way. Look for:

- **what the old code assumed** and the task broke: "the selection searched the whole diff, because there was one column";
- **what was reused** and what it saved: a setting of a library, a function that already did half of the work;
- **where a rule or a number comes from**: another part of the product, a wish of the user;
- **what the platform does** that the code has to work around: "over text that cannot be selected, Chrome moves the end of the selection to the edge of the column".

An explanation made up afterwards sounds the same as a true one, so each decision carries its source, and only these count: a line of code or a comment in it, a message of the user, an issue, the output of a run. What an agent considered on the way is a guess and stays out, and so does any story of attempts and rejected variants. Code written in another chat has its messages there: `bb thread search` finds it.

The list is ready when each changed file has a decision with a source or the words "no source".

### Brief the subagent

Start it with an empty context, not as a fork of the chat, and wait for its answer. The brief holds only this:

- the task in these words: "Write a guide that tells how the task became this code: which decisions were made and why these lines were changed. It is not a review: the person does the review.";
- the path of this file and the sections to follow;
- the worktree and the base, or the id of the guide to update;
- the language of the chat and what the user asked for in their own words;
- the decisions, each with the files it concerns, what forced it, and its source. The layout of the guide is the subagent's work.

It answers with the link `publish` printed, the routes with their sizes and, for an update, what changed in the guide.

## 2. Find the decision behind every edit

The diff is everything since the fork from the base: commits, uncommitted edits and untracked files. Read all of it with the unchanged code around it, and the old version of what was changed.

For each edit answer: what did the old code do here, why was that no longer enough, why is the edit in this place, why is it done this way? The brief gives the decisions; the code confirms them. When the code says otherwise, the code is right.

The code itself answers a part of these questions: who else calls the function, what the old line assumed, what a comment or a test says. What anybody wanted comes from the brief alone. When nothing tells why, say what the old code did and what it does now, and stop there.

You are ready when every edit hangs on a decision.

## 3. Lay out the routes

Write the list of decisions with their files before running commands.

- **The first route is the decision that does what the task asked for**, even when it is the smallest. It shows the edit without which the rest would not exist.
- **The next routes follow from it**, in the order the person would ask: this is on now, so what stopped working, and what had to change because of that? What was decided on its own comes after them.
- **Code of one decision stays together** across files. Two decisions in one topic are two routes.
- **A step is one edit shown whole**: the entire new function or the entire changed block, about a screen. Pieces of several files share a step when they are one edit, such as a value passed through them. A long new file is split at its functions.
- **A file is opened once in a route.** Come back to it in another route when the code there comes from another decision. A function changed by two decisions is shown whole in the first, and the file note names the second.
- **Inside a route, follow the call from the entry point**: the button, the endpoint or the command, then what it calls. Types, schemas, settings and shared helpers go right before the step that uses them.
- **A route is one sitting**: aim at 200 changed lines, 400 is the limit. A larger decision is made of smaller ones; give each a route.
- **Tests go with the decision they confirm**, after the code, or before it when they tell the rules more briefly than the code does. When they would push the route over the limit, give them a route of their own right after it.
- **Documentation goes last in the route** whose behaviour it describes.
- **Mechanical changes** go to the single `mechanical` route: import edits in existing files, renames, calls adjusted to a new signature, lock files, generated code, formatting. The imports of a new file stay with its first step. Code that decides anything goes to a main route, however short.

## 4. Write the texts

The person knows the task and looks at the card with one question: why is the code like this?

**The old code does X. With this task that breaks because Y. So we do Z.** Tell the parts this decision has.

- **Route title**: two to six words that name the decision or what forced it: "One request checks and marks".
- **Route text** (`--reason`): two to four short sentences. What forced the decision and what was done.
- **Step title**: names the edit, starting with a verb: "Mark the link as used".
- **Step note** (`--note`): most steps do without it.
- **Overview**: two to four sentences on how the change is built. What does the main work, which assumption of the old code broke, where the rest of the lines went.

**The check for every text: could it have been written before the code existed?** Then it retells the task. Write what is seen only in the code.

| Retells the task                                                      | Tells the decision                                                                                                                     |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| "Mark the link as used, so that nobody can enter with an old letter." | "We check the link and mark it as used in one request to the database. With two requests, two quick clicks would both pass the check." |
| "Send the letter in the background, so that the form answers fast."   | "The letter goes through the queue that already sends invoices. It repeats a failed send by itself, so the form has no code for that." |

The same in Russian:

- «Проверяем ссылку и помечаем её использованной одним запросом к базе. Если делать это двумя запросами, два быстрых клика оба пройдут проверку.»
- «Письмо отправляем через очередь, которая уже рассылает счета. Она сама повторяет неудачную отправку, поэтому в форме такого кода нет.»

How to write a sentence that is read once:

- One thought per sentence, in plain verbs: added, check, save, skip. Join cause and result with "so that", "because", "otherwise", "if".
- Keep the extra word that makes the sentence easier; ten easy words are shorter to read than five dense ones.
- Name a function, a setting or an event when the decision is about it, and say in the same sentence what it does. The person will see the name in the code below.
- A number or an observation goes in only as it stands in its source.
- Leave out praise and general virtues: "cleaner", "more convenient", "for consistency" name no decision.

### The card of a route

The page shows each route as a card. From the card alone the person learns what happened in every file, and then opens the files to read them. An open file shows the notes of all routes that touch it, so together they tell the whole change of the file.

- **File note** (`file describe`), for every file of a main route: why the edit is in this file and why it is done this way, one or two short sentences. "The mark is set here and not in the form: links from the admin panel go through this function too." A file that only passes a value along says from where to where. A file touched by several routes gets its own note in each.
- **Key code**: the lines where the decision is visible: the condition that decides, the call that does the work, the line that was wrong and what replaced it. Pick them for one or two files of a route, 12 lines in all, and only where they make sense without the code around them. Files that pass a value along do with the note.
- **Flowchart** (`--flow`): for a route whose code chooses between outcomes or goes through several stages in order, when one sentence cannot hold them. It shows what happens to the person or the data, in their words. Three to seven nodes, `flowchart TD`, a question is a hexagon with labelled ways out: `used{{"Was the link used?"}} -->|yes| no["Show the error"]`. Put labels in double quotes.

### The diagram of the overview

**A diagram** helps when three or more parts of the change call each other or pass data across files, and the texts alone leave the picture unclear. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

## 5. Build and check the guide

```bash
bb diff-guide create "Password reset" --worktree ~/work/shop --base origin/main --overview 'The letter and its repeats are done by the queue that already sends invoices. New is only the link: it lives in its own table, because it has to work once and expire.'
bb diff-guide route create request "The answer does not depend on the account" --reason 'The form answers before it looks for the account. If it looked first, the answer would take longer for a registered address, and the delay would tell who has an account.'
bb diff-guide step create request "Accept an address and send the letter" src/reset.ts:10-42 src/routes.ts:8
bb diff-guide file describe request src/reset.ts:18-23 'The search for the account moved into the job of the queue, so the answer never waits for it.'
bb diff-guide file describe request src/routes.ts 'The route stands outside the group that requires a session.'
bb diff-guide route update request --flow 'flowchart TD
  form("Address is sent") --> same["The same answer at once"]
  form --> job["Job in the queue"]
  job --> known{{"Is there an account?"}}
  known -->|yes| letter["Send the letter"]
  known -->|no| nothing["Do nothing"]'
bb diff-guide route create rest "Mechanical changes" --kind mechanical
bb diff-guide unplaced
bb diff-guide show
bb diff-guide publish
```

Quote texts in single quotes: the shell runs backticks inside double ones. Take line numbers from the files as they are now. Blank lines and closing brackets count as changed lines, so the ranges of a new file follow one another without gaps: `1-42`, then `43-90`.

Commands work on the latest guide of the chat. When the chat has several guides in work, pass `--guide <id>` to every command.

`unplaced` prints what no step contains. Put each remainder where its decision is; sweeping it into the mechanical route hides code from the person.

**Read the texts before `publish`** as `show` prints them, like someone who has not seen the code. For each route and each file say why the code is like this. Rewrite a text that could have been written before the code existed, and a sentence that has to be read twice. Then compare each statement with the code of its step, and each way through a flowchart with the condition in the code. Cross out a cause that neither the brief nor the code gives. The guide is ready when every card tells a decision and `unplaced` is empty.

## 6. Hand over

The agent of the chat reads the texts in `bb diff-guide show` and compares them with what it knows: each cause has its source, and no decision is missing. It corrects what is wrong with `route update` or `step update` and publishes again.

Then it says that the guide is ready and puts its link into the answer, on a line of its own and outside of code:

```text
::diff-guide{id="1a2b3c4d"}
```

The chat shows it as a card, and the person opens the guide with a click when they are ready. Add a few lines: the worktree and the base, how many lines and routes. From here the person reads and reviews; answer their questions about the code when they ask.

## Tests written before the code

The diff holds tests and few or no implementations. The decisions are about behaviour: which rule was chosen where several were possible, and why.

- A route is one capability, a step is one rule with the tests that state it. Order the rules from the usual case to the edge cases and failures.
- Titles state the rule: "A used link is rejected", not "Test reset 3".
- Fixtures and fakes go right before the first test that uses them.
- The diagram is left for the code to come.

## Updating a guide

The code changed after the guide was written, or the user asks for a different layout. The brief names the decisions behind the new edits.

1. Run `bb diff-guide show --guide <id>` and read the diff again. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. Read the code of every edited step and correct its title, note and pieces, and the text of its route, the file notes, the key code and the flowchart of its route, where they no longer tell the change. A step without pieces has lost its code: delete it.
3. Place what `unplaced` prints under its decision, or give it a new route. Give a text to every main route that has none and a note to each of its files, correct the overview, read the texts as in section 5, then `publish`. The person's open tab offers to update. Answer with what changed in the guide and its link.

Keep the ids and the order of routes that still fit: the person is in the middle of them.

## Showing an earlier guide

The tab hides guides that are read or merged. Find the one the user means in `bb diff-guide list` and answer with its link, `::diff-guide{id="<id>"}`.
