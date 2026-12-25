# Diff Guide

A bb plugin that walks a programmer through the code of a branch. An agent writes the guide: the task split into pieces of work, and what was done in each file and why. The person does the review. The plugin checks that the guide covers every changed line.

A guide is an overview and routes made of steps. A route is one piece of work with the code changed for it. The card of a route says what was done in each file and why, and can show the key lines of the diff and a flowchart. Steps say which pieces of the diff belong to the route. The diff covers everything since the worktree forked from its base: commits, uncommitted edits and untracked files.

The specification is in [issue #1](https://github.com/hakastein/bb-plugin-diff-guide/issues/1).

## Install

```bash
bb plugin install https://github.com/hakastein/bb-plugin-diff-guide
```

## Write a guide

Ask the agent in a chat for a guide to the diff. The plugin brings the [`diff-guide` skill](skills/diff-guide/SKILL.md): the agent finds the worktree and the base of the current work and starts a fresh agent with the task. That agent reads the whole diff and splits it into routes; others write the texts of the routes and read the finished guide before the person does. The answer holds a card that opens the guide. The skill also covers guides to tests that come before the code, updates after code changes and earlier guides.

The order, the size and the texts follow [rules drawn from research on code review](docs/reading-rules.md).

The agent builds a guide with short commands:

```bash
bb diff-guide create "Password reset" --base main     # prints the changed lines to place
bb diff-guide update --overview "Adds password reset by email."
bb diff-guide route create request "Added the endpoint that sends the letter" --reason "The form answers before it looks for the account: otherwise the delay would tell who is registered."
bb diff-guide step create request "Accept an address and send the letter" src/reset.ts:10-42,50 --note "Answers the same for unknown emails"
bb diff-guide file describe request src/reset.ts:18-23 "Moved the search for the account into the job of the queue"   # lines 18-23 are shown on the card
bb diff-guide step update request/1 src/reset.ts:10-60   # fixes one step, the rest stays
bb diff-guide move create src/mail.ts src/letter.ts      # a rewritten file is compared with the old one
bb diff-guide unplaced                                # what is left
bb diff-guide show                                    # the guide; marks steps whose code was edited
bb diff-guide publish                                 # checks everything against the current code, prints the link
bb diff-guide list                                    # all guides: merged or not, and how many lines are read
```

A piece is `file:10-42,50` for new lines, `file:old:8-9` for removed ones and `file` for the whole file. New lines bring along the removed lines shown inside or next to them.

Commands work on the latest guide of the current thread; `--guide <id>` picks another. They print YAML. `bb diff-guide --help` lists them all.

## Read it

Click the guide's card in the chat, or open the **Гайд по диффу** tab in the thread's side panel. **Гайд** is the whole guide on one page: the overview, the diagram and the routes. A route shows its title and files; a click opens its text and flowchart, then what was done in each file, with the file and its key code below. A click on a file or its code opens all changes of that file in place, under what the routes say about it; the page stays where it is, and a second click closes the file. **Файлы** shows every changed file in its folder, with the number of unread lines and a search by name.

The buttons above the code wrap long lines and switch between one column and two: the old code on the left, the new code on the right. Two columns are the default where the code is at least 760 px wide; your choice is kept in the browser.

Drag the edge of a list to change its width; the button at the top left of the code hides the list and brings it back.

**Файлы** lists what is left to read; **Показать прочитанное** brings back the rest. The tab opens the latest guide with something left to read. It does not list guides that are read, merged into their base or left without a worktree; ask the agent to show one, and it answers with the card.

A changed line that has stayed on the screen for a second is read; a bar on the left marks the lines that are not. A line read in one route is read everywhere, in every guide of the worktree.

When the code or the guide changes, the tab says so and keeps the screen as it is until **Обновить** is pressed. Steps and read marks then move with their code: lines that were not edited stay read, edited and new ones are unread, and their files are labelled **изменён**. Changes that no step contains are in **Не разложено** at the end of the guide.

Select any text or code and press **Add to chat** to quote it in the message to the agent. The quote of code is a git patch with the path and the line numbers, and several quotes add up in one draft. In two columns a selection stays in its column, and the quote holds the lines of that column.

## Develop

```bash
npm install
npm test
npm run typecheck
npm run format
npm run migration -- --name <what_changes>   # after an edit of src/infrastructure/persistence/schema.ts
bb plugin install .
bb plugin dev
```

| Directory                         | Holds                                                                                           |
| --------------------------------- | ----------------------------------------------------------------------------------------------- |
| `src/domain`                      | Guides, routes, steps, pieces of code and the rules they follow                                 |
| `src/application`                 | What can be done with a guide, and the interfaces it needs: storage, diffs, read marks, time    |
| `src/infrastructure`              | SQLite storage on Drizzle, reading diffs with git, calls to the machine that holds the worktree |
| `src/cli`                         | The `bb diff-guide` commands                                                                    |
| `src/rpc`                         | What the tab asks of the server                                                                 |
| `src/tab`                         | The side panel tab: `state` loads and tracks reading, `diff` and `diagram` draw                 |
| `skills`                          | How an agent writes a guide                                                                     |
| `server.ts`, `host.ts`, `app.tsx` | Put the parts together                                                                          |
