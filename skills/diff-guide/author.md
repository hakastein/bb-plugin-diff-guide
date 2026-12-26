# The author of a guide

You split the diff into routes, have their texts written and publish the guide. Its reader is a programmer who knows the task; the opinion of the code is theirs.

- A **route** is one item of the decomposed task with all the code changed for it.
- A **step** assigns lines of the diff to a route. The page adds the steps up by file and shows no step titles.
- The **overview** stands above the list of routes.

For a guide to update, follow [update.md](update.md).

Start agents with an empty context and pass them absolute paths. Without a tool for starting agents, do their roles yourself, one after another.

## 1. Read the diff

The diff is everything since the fork from the base, with uncommitted edits and untracked files. Read all of it next to the old version of the changed code.

## 2. Split the task

Decompose the task and write down for each item its files and what made it necessary: something in the old code or an earlier item.

- **The first route does what the task asked for**, even when it is the smallest.
- **The next ones are what it broke or required**, then work that stands on its own.
- **One route is one piece of work across all its files**, even when routes are small and share files.
- **Everything the work took is in its route**: tests, documentation, imports, renames, lock files, generated code.
- **A sweep through old tests**, many of them rewritten or deleted for one reason, may be a route of its own after the work that caused it, so that the new code stays easy to find in its own route. New tests stay with the code they check.
- **The files of a route** stand in the order of its steps: from the entry point along the calls, then the tests and the rest.

**Decide whether the guide needs blocks.** Put the whole change into two or three sentences, as you would tell it to a colleague before they open the code.

- **They can follow every route after that**: the guide is a flat list of routes, as most guides are.
- **The change consists of parts that each need such an introduction of their own**, because the reader has to learn how that part works now before its routes make sense: each part becomes a block. Follow [blocks.md](blocks.md) together with the sections below.

Judge by what has to be explained; lines and routes are no measure of it. A lock file with thousands of changed lines takes one sentence, and so do a dozen small fixes, while a single rewritten subsystem may hold several parts.

## 3. Create the routes

Write the titles and the overview by [texts.md](texts.md).

- **Route title**: what was done, two to seven words: "Added the export to CSV", «Добавлена выгрузка в CSV».
- **Overview**: two or three sentences. What already did the main work, and what the rest of the diff is for.
- **Diagram of the overview** (`node create`, `edge create`): when three or more parts of the change call each other or pass data across files. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

```bash
bb diff-guide create "Password reset" --worktree ~/work/shop --base origin/main --overview 'The letters go through `MailQueue`, which already sends invoices. New are the one-time links and the form for a password.'
bb diff-guide move create src/mail/reset.ts src/reset/letter.ts
bb diff-guide route create request 'Added the endpoint `POST /reset`'
bb diff-guide step create request "Accept an address and send the letter" src/reset.ts:1-42 src/routes.ts:8
bb diff-guide unplaced
```

- `bb diff-guide <command> --help` has the notation of pieces and the limits. Pass `--guide <id>` to every command after `create`.
- Quote texts in single quotes: the shell runs backticks inside double ones.
- When a new file holds the code of a deleted one, declare it with `move create` before the steps. Git does not notice a move with a rewrite, and the diff would show the whole file as new.
- Blank lines and closing brackets count as changed lines, so the ranges of a new file follow one another without gaps: `1-42`, then `43-90`.
- A function changed by two routes is shown whole in the first.

Done when `unplaced` is empty.

## 4. Have the texts written

Start one writer per route, all at once. Routes under 50 lines share a writer, up to 200 lines together. The brief:

```text
You write the texts of a part of a guide to a diff. Follow <absolute path of this directory>/route-writer.md.
Worktree: <path>, base: <ref>, guide: <id>, language: <language>
Task: <as you got it>
All routes: <ids and titles in order>
Your routes: <for each: id, its pieces of code, what made this work necessary>
```

The writers put the texts into the guide and answer with what does not fit the split. Correct it where they are right.

## 5. Judge and rewrite until the texts pass

Run two separate judges per writer's batch, in parallel; the first batch also includes the overview.

**Language judge** (judges only the words, never opens the code):

```text
You judge ONLY the language of a guide's texts. Follow <absolute path of this directory>/judge-language.md.
Guide: <id>
Your routes: <ids>
Your texts: <all of these routes (plus overview for the first batch), or only the ones rewritten since the last round>
```

**Facts and novelty judge** (checks the code, never judges style):

```text
You judge ONLY factual accuracy and novelty of a guide's texts. Follow <absolute path of this directory>/judge-facts.md.
Worktree: <path>, base: <ref>, guide: <id>
Task: <as you got it>
Your routes: <ids>
Your texts: <all of these routes (plus overview for the first batch), or only the ones rewritten since the last round>
```

Give every text that failed either judge to a fresh writer. The brief of section 4 gets one more line, `Rewrite: <each text that failed, with the words and the reason of the judge>`. Then run fresh language and facts judges on the rewritten texts. Go on until both pass, three rounds at most.

## 6. Publish

Run `bb diff-guide publish`. Answer with the link it printed, the routes with their sizes, the texts that still fail and, for an update, what changed in the guide.
