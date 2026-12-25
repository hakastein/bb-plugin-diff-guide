---
name: diff-guide
description: Write a guide that walks a programmer through the code of a branch in bb's side panel, with the task split into pieces of work and a note on what was done in each file and why. Use when the user asks for a guide to a diff or to tests written before the code, wants a guide updated after code changes, or asks to show an earlier guide. The guide explains the changes; it is not a code review.
---

# Diff guide

**A guide walks a programmer through the code of a task: the work it was split into, what was done in each file and why.**

Think of how a task is decomposed before the work: write the service, add the controller, put a button on the page. The guide is the same list after the work, with the code under every item. From the list alone the reader sees the whole change; from an item, which files it took and what was done in each; from a file, the code.

The reader knows the task and reads code. Talk about the code: name the function, the setting, the attribute, the event. Any task can be solved in many ways, so say why this one was taken where the code does not show it: what in the old code forced the edit, why it is in this place. These are the **decisions**.

The guide is one page: the overview, then the list of the work with the files of every item. A click on an item opens its card, a click on a file opens all its changes in place.

The person does the review. The guide, the messages between agents and the answer in the chat tell what was decided and why; the opinion of the code is the person's.

- The **overview** tells the task as it looks in the code: what already did the main work, and what was left to write or to fix.
- A **route** is one piece of work with all the code changed for it. Its title is a line of the list.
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

- **what the old code assumed** and the task broke: "the total was counted once, at checkout, because a paid order could not be edited";
- **what was reused** and what it saved: a setting of a library, a function that already did half of the work;
- **where a rule or a number comes from**: another part of the product, a wish of the user;
- **what the platform does** that the code has to work around: "MySQL commits the open transaction on `ALTER TABLE`, so a failed migration is not rolled back as a whole".

An explanation made up afterwards sounds the same as a true one, so each decision carries its source, and only these count: a line of code or a comment in it, a message of the user, an issue, the output of a run. What an agent considered on the way is a guess and stays out, and so does any story of attempts and rejected variants. Code written in another chat has its messages there: `bb thread search` finds it.

The list is ready when each changed file has a decision with a source or the words "no source".

### Brief the subagent

Start it with an empty context, not as a fork of the chat, and wait for its answer. The brief holds only this:

- the task in these words: "Write a guide that walks a programmer through this code: the task split into pieces of work, what was done in each file and why. It is not a review: the person does the review.";
- the path of this file and the sections to follow;
- the worktree and the base, or the id of the guide to update;
- the language of the chat and what the user asked for in their own words;
- the task, and the decisions, each with the files it concerns, what forced it, and its source. The layout of the guide is the subagent's work.

It answers with the link `publish` printed, the routes with their sizes and, for an update, what changed in the guide.

## 2. Find the decision behind every edit

The diff is everything since the fork from the base: commits, uncommitted edits and untracked files. Read all of it with the unchanged code around it, and the old version of what was changed.

For each edit answer: what did the old code do here, why was that no longer enough, why is the edit in this place, why is it done this way? The brief gives the decisions; the code confirms them. When the code says otherwise, the code is right.

The code itself answers a part of these questions: who else calls the function, what the old line assumed, what a comment or a test says. What anybody wanted comes from the brief alone. When nothing tells why, say what the old code did and what it does now, and stop there.

**Moved files**: git takes a file that was moved and rewritten for a deleted and a new one. When a new file holds the code of a deleted one, declare it before the steps: `bb diff-guide move create <old path> <new path>`. The diff then compares the two, as with any renamed file, and shows only what was really changed.

You are ready when you can say of every edit what was done and why.

## 3. Lay out the routes

Write the list of the work with its files before running commands. Read it alone, without the texts below: is this how a programmer would split the task, and is the whole task there?

- **The first route is the work that does what the task asked for**, even when it is the smallest. It shows the edit without which the rest would not exist.
- **The next routes follow from it**, in the order the person would ask: this is on now, so what stopped working, and what had to change because of that? Work that stands on its own comes after them.
- **One route is one piece of work**, across all its files. Adding a column, writing the job that fills it and showing the value on the page are three routes, even when they are small and share files.
- **A step is one edit shown whole**: the entire new function or the entire changed block, about a screen. Pieces of several files share a step when they are one edit, such as a value passed through them. A long new file is split at its functions.
- **A file is opened once in a route.** Come back to it in another route when the code there belongs to other work. A function changed by two routes is shown whole in the first, and the file note names the second.
- **Inside a route, follow the call from the entry point**: the button, the endpoint or the command, then what it calls. Types, schemas, settings and shared helpers go right before the step that uses them.
- **A route is one sitting**: aim at 200 changed lines, 400 is the limit. Larger work is made of smaller pieces; give each a route.
- **Tests go with the work they check**, after the code, or before it when they tell the rules more briefly than the code does. When they would push the route over the limit, give them a route of their own right after it.
- **Documentation goes last in the route** whose behaviour it describes.
- **Mechanical changes** go to the single `mechanical` route: import edits in existing files, renames, calls adjusted to a new signature, lock files, generated code, formatting. The imports of a new file stay with its first step. Code that decides anything goes to a main route, however short.

## 4. Write the texts

**Every text says what was done, without a narrator: "Removed the hardcoded address", «Убран хардкод адреса».** The edit comes first, then the reason. Leave out "we" and "I". Name the edit itself: from "the report takes the currency from the order" the reader cannot tell whether the line is new, moved or replaced.

In Russian the edit is a short participle:

| What happened     | Template                             | Example                                                                           |
| ----------------- | ------------------------------------ | --------------------------------------------------------------------------------- |
| new code          | Добавлен X: что он делает            | «Добавлен `InvoiceMailer`: он собирает письмо и кладёт его в `MailQueue`.»        |
| removed           | Убран X из Y. Откуда значение теперь | «Убран хардкод `currency = "USD"` из `PriceFormatter`. Валюта берётся из заказа.» |
| replaced          | X заменён на Y там-то                | «`md5` заменён на `password_hash` в `UserService::register`.»                     |
| moved             | X перенесён в Y                      | «Проверка остатка перенесена в `Cart.addItem`.»                                   |
| corrected         | Исправлен X: что происходит теперь   | «Исправлена `parseDate`: дата без часового пояса читается как UTC.»               |
| a value passed on | В X передан Y                        | «В `ReportQuery` передан `companyId`.»                                            |
| a limit           | X ограничен Y                        | «Выгрузка ограничена 10 000 строк.»                                               |
| a test            | Добавлен тест: что проверяется       | «Добавлен тест: второй платёж с тем же ключом отклоняется.»                       |
| documentation     | Описан X                             | «Описаны переменные `SMTP_HOST` и `SMTP_PORT`.»                                   |

How the new code works is told in the same form: «на повторный запрос возвращается сохранённый ответ», «просроченные ссылки отбрасываются по `expires_at`». The cause is told as a plain fact, with the one who acts: «`loadOrders` делал запрос на каждую строку таблицы», «`fetch` не считает ответ 500 ошибкой».

- **Route title**: what was done, two to seven words: "Added the export to CSV", «Добавлена выгрузка в CSV». The titles in a row are the decomposition of the task.
- **Route text** (`--reason`): two to four short sentences. **The old code did X. With this task that breaks because Y. So Z was done.** Tell the parts this work has, with the names from the code.
- **Step title**: names the edit in the same form. **Step note** (`--note`): most steps do without it.
- **Overview**: the task in the terms of the code, two to five sentences. What already did the main work, what was left to do, which assumption of the old code broke, where most of the lines went.

**The check for every text: could it have been written before the code existed?** Then it retells the task.

| Says nothing about the code                                           | Tells what was done and why                                                                                        |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| "Mark the link as used, so that nobody can enter with an old letter." | "The check and the mark are joined in one `UPDATE`. With two queries, two quick clicks would both pass the check." |
| "The currency used to be here, among the constants."                  | "Removed the hardcoded `currency = "USD"` from `PriceFormatter`. The currency now comes from the order."           |
| "The same in the monthly report."                                     | "Replaced `loadOrders` with `OrderQuery` in `MonthlyReport`."                                                      |

### No questions left

The person reads a text next to the code and must not stop to ask "why is it here?", "what for?", "so is it connected or not?". A question is not answered with one more sentence; the text is built so that it does not arise:

- **The need comes before the thing.** "Added the class `GatewayThrottle`" makes one ask what it is for. First the rule it serves, then its name: «Платёжный шлюз отвечает 429, если запросы идут чаще раза в секунду. Паузу между ними держит новый класс `GatewayThrottle`.»
- **The size is explained where it surprises.** When the task sounds like one line and the diff has hundreds, the overview says at once what the rest of them do.
- **The words match the code beside them.** "The cache is connected to the repository" next to `constructor(private prices: PriceCache)` leaves one guessing. Name what is seen there: «`PriceCache` передан в конструктор `PriceRepository`. Метод `find` сначала ищет цену в нём, потом в базе.» Pick the key code that shows it.
- **The short form wins.** «`Paginator` умеет листать по курсору. В него передан `cursor` вместо номера страницы.» Anything the code beside it already shows is left out.

How to write a sentence that is read once:

- One thought per sentence, in plain verbs: added, removed, replaced, moved, passed. Join cause and result with "so that", "because", "otherwise", "if".
- Keep the extra word that makes the sentence easier; ten easy words are shorter to read than five dense ones.
- Put names from the code in backticks; the page shows them as code. Say what a function does the first time you name it.
- A number or an observation goes in only as it stands in its source.
- Leave out praise and general virtues: "cleaner", "more convenient", "for consistency" name no decision.

### The card of a route

The page shows each route as its title and files, and a click opens the card. From the card alone the person learns what happened in every file, and then opens the files to read them. An open file shows the notes of all routes that touch it, so together they tell the whole change of the file.

- **File note** (`file describe`), for every file of a main route: first what was done in the file, then why, when the code does not show it. One or two short sentences: "Removed the hardcoded currency", "Added the field `expiresAt`, filled in `createLink`", "Passed `companyId` to `ReportQuery`". A file with one obvious edit does with the first half. Each note stands on its own: the reader may open that file only. A file touched by several routes gets its own note in each.
- **Key code**: the lines where the decision is visible: the condition that decides, the call that does the work, the line that was wrong and what replaced it. Pick them for one or two files of a route, 12 lines in all, and only where they make sense without the code around them. Files that pass a value along do with the note.
- **Flowchart** (`--flow`): for a route whose code chooses between outcomes or goes through several stages in order, when one sentence cannot hold them. The nodes name conditions, calls and results as they are in the code. Three to seven nodes, `flowchart TD`, a question is a hexagon with labelled ways out: `used{{"Was the link used?"}} -->|yes| no["Show the error"]`. Put labels in double quotes.

### The diagram of the overview

**A diagram** helps when three or more parts of the change call each other or pass data across files, and the texts alone leave the picture unclear. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

## 5. Build and check the guide

```bash
bb diff-guide create "Password reset" --worktree ~/work/shop --base origin/main --overview 'Letters and their repeats are done by `MailQueue`, which already sends invoices. What was left: an endpoint that takes the address, a table for one-time links and the form for a new password.'
bb diff-guide route create request 'Added the endpoint `POST /reset`' --reason 'The handler answers before it looks for the account. If it looked first, a registered address would take longer to answer, and the delay would tell who has an account.'
bb diff-guide step create request "Accept an address and send the letter" src/reset.ts:10-42 src/routes.ts:8
bb diff-guide file describe request src/reset.ts:18-23 'Added `requestReset`: `SendResetLetter` is put into `MailQueue`, the answer is sent at once. The search for the account is inside the job.'
bb diff-guide file describe request src/routes.ts 'Added the route outside the `auth` group: the person has no session yet.'
bb diff-guide route update request --flow 'flowchart TD
  handler("requestReset") --> same["202, the same for every address"]
  handler --> job["SendResetLetter in MailQueue"]
  job --> known{{"findByEmail found an account?"}}
  known -->|yes| letter["Create a link, send the letter"]
  known -->|no| nothing["Finish the job"]'
bb diff-guide route create rest "Mechanical changes" --kind mechanical
bb diff-guide unplaced
bb diff-guide show
bb diff-guide publish
```

Quote texts in single quotes: the shell runs backticks inside double ones. Take line numbers from the files as they are now. Blank lines and closing brackets count as changed lines, so the ranges of a new file follow one another without gaps: `1-42`, then `43-90`.

Commands work on the latest guide of the chat. When the chat has several guides in work, pass `--guide <id>` to every command.

`unplaced` prints what no step contains. Put each remainder with the work it belongs to; sweeping it into the mechanical route hides code from the person.

**Read the texts before `publish`** as `show` prints them, like someone who has not seen the code. First the titles in a row: is the whole task there? Is every text free of a narrator? Does any of them leave a question? Then for each file: what was done? Rewrite a text that could have been written before the code existed, and a sentence that has to be read twice. Then compare each statement with the code of its step, and each way through a flowchart with the condition in the code. Cross out a cause that neither the brief nor the code gives. The guide is ready when every file says what was done in it and `unplaced` is empty.

## 6. Hand over

The agent of the chat reads the texts in `bb diff-guide show` and compares them with what it knows: each cause has its source, and no decision is missing. It corrects what is wrong with `route update` or `step update` and publishes again.

Then it says that the guide is ready and puts its link into the answer, on a line of its own and outside of code:

```text
::diff-guide{id="1a2b3c4d"}
```

The chat shows it as a card, and the person opens the guide with a click when they are ready. Add a few lines: the worktree and the base, how many lines and routes. From here the person reads and reviews; answer their questions about the code when they ask.

## Tests written before the code

The diff holds tests and few or no implementations. The work is the behaviour the tests describe.

- A route is one capability, a step is one rule with the tests that state it. Order the rules from the usual case to the edge cases and failures.
- Titles state the rule: "A used link is rejected", not "Test reset 3".
- Fixtures and fakes go right before the first test that uses them.
- The diagram is left for the code to come.

## Updating a guide

The code changed after the guide was written, or the user asks for a different layout. The brief names the decisions behind the new edits.

1. Run `bb diff-guide show --guide <id>` and read the diff again. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. Read the code of every edited step and correct its title, note and pieces, and the text of its route, the file notes, the key code and the flowchart of its route, where they no longer tell the change. A step without pieces has lost its code: delete it.
3. Place what `unplaced` prints in the route whose work it belongs to, or give it a new route. Give a text to every main route that has none and a note to each of its files, correct the overview, read the texts as in section 5, then `publish`. The person's open tab offers to update. Answer with what changed in the guide and its link.

Keep the ids and the order of routes that still fit: the person is in the middle of them.

## Showing an earlier guide

The tab hides guides that are read or merged. Find the one the user means in `bb diff-guide list` and answer with its link, `::diff-guide{id="<id>"}`.
