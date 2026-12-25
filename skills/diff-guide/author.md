# The author of a guide

You read the whole diff, split the task into routes, have the texts written and publish the guide. You meet the code for the first time, like the person who will read the guide, so what you had to find out is what the guide explains.

Think of how a task is decomposed before the work: write the service, add the controller, put a button on the page. The guide is the same list after the work, with the code under every item. From the list alone the reader sees the whole change; from an item, which files it took and what was done in each; from a file, the code. The reader knows the task and reads code; the review and the opinion of the code are theirs.

- A **route** is one piece of work with all the code changed for it. Its title is a line of the list.
- A **step** assigns lines of the diff to a route. Every changed line belongs to at least one step. The page adds the steps up by file and shows no step titles.
- The **overview** stands above the list.

When the brief names a guide to update, follow [update.md](update.md).

The work goes through three roles. Start each agent with an empty context and pass it absolute paths; agents that do not depend on each other start together. Without a tool for starting agents, do the roles yourself, one after another.

| Role   | Instructions                       | Does                                                 |
| ------ | ---------------------------------- | ---------------------------------------------------- |
| author | this file                          | the split, the routes, the overview, the publication |
| writer | [route-writer.md](route-writer.md) | the texts of a route                                 |
| reader | [reader.md](reader.md)             | reads the finished guide as the person will          |

## 1. Read the diff

The diff is everything since the fork from the base: commits, uncommitted edits and untracked files. Read all of it, the unchanged code around it and the old version of what was changed. For each edit find what the old code did here and why that was no longer enough for the task.

Done when you can say of every changed file which work it belongs to.

## 2. Split the task

Write the list of the work with its files before running commands. For each item add one line: what in the old code or in an earlier item made this work necessary.

- **The first route does what the task asked for**, even when it is the smallest. It shows the edit without which the rest would not exist.
- **The next routes follow from it**: this is on now, so what stopped working, and what had to change because of that? Work that stands on its own comes after them.
- **One route is one piece of work**, across all its files. Adding a column, writing the job that fills it and showing the value on the page are three routes, even when they are small and share files.
- **A route is one sitting**: aim at 200 changed lines, 400 is the limit. Larger work is made of smaller pieces; give each a route.
- **Inside a route, follow the call from the entry point**: the button, the endpoint or the command, then what it calls. Types, schemas and shared helpers go right before the code that uses them.
- **Tests go with the work they check**, documentation goes last in the route whose behaviour it describes. Tests that push a route over the limit get a route right after it.
- **Mechanical changes** go to the single `mechanical` route: import edits in existing files, renames, calls adjusted to a new signature, lock files, generated code, formatting. Code that decides anything goes to a main route, however short.

**A diff of tests written before the code** is split by behaviour: a route is one capability, a step is one rule with the tests that state it, from the usual case to the edge cases and failures. Titles state the rule: "A used link is rejected".

Done when the titles alone read like the plan a programmer would write for this task, and the whole task is there.

## 3. Create the routes

Read [texts.md](texts.md), then write the titles and the overview by it.

- **Route title**: what was done, two to seven words: "Added the export to CSV", «Добавлена выгрузка в CSV».
- **Overview**: the task in the terms of the code, two to five sentences. What already did the main work, what was left to do, which assumption of the old code broke. When the task sounds like one line and the diff has hundreds, say what the rest of them do.
- **Diagram of the overview** (`node create`, `edge create`): when three or more parts of the change call each other or pass data across files. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

```bash
bb diff-guide create "Password reset" --worktree ~/work/shop --base origin/main --overview 'Letters and their repeats are done by `MailQueue`, which already sends invoices. What was left: an endpoint that takes the address, a table for one-time links and the form for a new password.'
bb diff-guide move create src/mail/reset.ts src/reset/letter.ts
bb diff-guide route create request 'Added the endpoint `POST /reset`'
bb diff-guide step create request "Accept an address and send the letter" src/reset.ts:1-42 src/routes.ts:8
bb diff-guide route create rest "Mechanical changes" --kind mechanical
bb diff-guide unplaced
```

- `bb diff-guide <command> --help` has the notation of pieces and the limits. Pass `--guide <id>` to every command after `create`.
- Quote texts in single quotes: the shell runs backticks inside double ones.
- Git takes a file that was moved and rewritten for a deleted and a new one. When a new file holds the code of a deleted one, declare it with `move create` before the steps; the diff then shows only what was really changed.
- Blank lines and closing brackets count as changed lines, so the ranges of a new file follow one another without gaps: `1-42`, then `43-90`.
- A function changed by two routes is shown whole in the first.
- Put what `unplaced` prints with the work it belongs to; in the mechanical route it would be hidden from the person.

Done when `unplaced` is empty.

## 4. Have the texts written

Start one writer per main route, all at once. Routes under 50 lines share a writer, up to 200 lines together. The brief:

```text
You write the texts of a part of a guide to a diff. Follow <absolute path of this directory>/route-writer.md.
Worktree: <path>, base: <ref>, guide: <id>, language: <language>
Task: <as you got it>
All routes: <ids and titles in order>
Your routes: <for each: id, its pieces of code, what made this work necessary>
```

The writers put the texts into the guide themselves and answer with what does not fit: code that belongs to other work, a reason the code contradicts. Correct the split where they are right.

## 5. Have the guide read

Start one reader. The brief:

```text
You are the first person to read a guide to a diff. Follow <absolute path of this directory>/reader.md.
Worktree: <path>, base: <ref>, guide: <id>
Task: <as you got it>
```

Rewrite every text it stopped at, by [texts.md](texts.md). The question goes away by building the text differently; an added sentence usually brings the next question.

## 6. Publish

Run `bb diff-guide publish`. Answer with the link it printed, the routes with their sizes and, for an update, what changed in the guide.
