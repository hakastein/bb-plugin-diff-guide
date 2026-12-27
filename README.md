# Diff Guide

A bb plugin that walks a programmer through the code of a branch. An agent writes the guide: the task split into pieces of work, and what was done in each file and why. The person does the review. The plugin checks that the guide covers every changed line.

A guide is an overview and routes made of steps. A route is one piece of work with the code changed for it. The card of a route says what was done in each file and why, and can show the key lines of the diff and a flowchart. Steps say which pieces of the diff belong to the route. The routes of a large change can be grouped into blocks. A block is one part of the change, with a summary, a diagram of its own and a page that shows only its routes. The diff covers everything since the worktree forked from its base: commits, uncommitted edits and untracked files.

The specification is in [issue #1](https://github.com/hakastein/bb-plugin-diff-guide/issues/1). [Issue #20](https://github.com/hakastein/bb-plugin-diff-guide/issues/20) specifies blocks and read marks.

## Install

```bash
bb plugin install https://github.com/hakastein/bb-plugin-diff-guide
```

## Write a guide

Ask the agent in a chat for a guide to the diff. The plugin brings the [`diff-guide` skill](skills/diff-guide/SKILL.md): the agent finds the worktree and the base of the current work and starts a fresh agent with the task. That agent reads the whole diff and splits it into routes; others write the texts of the routes, judge them and rewrite what fails. The answer holds a card that opens the guide. The skill also covers updates after code changes and earlier guides.

The order and the texts follow [rules drawn from research on code review](docs/reading-rules.md).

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
bb diff-guide list                                    # all guides: merged or not, and how many files are read
```

A piece is `file:10-42,50` for new lines, `file:old:8-9` for removed ones and `file` for the whole file. New lines bring along the removed lines shown inside or next to them.

Blocks help when a guide has too many routes to take in at once. A guide without them is a flat list of routes. These commands group the routes of a guide, including one that was written flat:

```bash
bb diff-guide block create letter "Sending the letter" --summary "Writes the letter with the link and sends it from the queue."
bb diff-guide route update request --block letter             # moves a route into the block; `route create` takes --block too
bb diff-guide node create letter "Sending the letter"         # the diagram of the guide connects blocks
bb diff-guide node create request "Endpoint" --block letter   # the diagram of a block connects its routes
bb diff-guide block update letter --title "The letter"        # changes the title, the summary or, with --before, the order
bb diff-guide block delete letter                             # deletes the block and its diagram, keeps its routes
```

`publish` checks the blocks if the guide has any. Every block needs a summary and at least one route, and every route has to be in a block. A node of the guide's diagram has to carry the id of a block, and a node of a block's diagram the id of one of its routes.

Commands work on the latest guide of the current thread; `--guide <id>` picks another. Only `bb diff-guide delete <id>` always needs the id, which `list` prints, because a deleted guide cannot be restored. Commands print YAML. `bb diff-guide --help` lists them all.

## Read it

Click the guide's card in the chat, or open the **Гайд по диффу** tab in the thread's side panel. The tab has two sections: **Гайд** leads through the routes, and **Файлы** shows every changed file in its folder, with a search by name.

A guide without blocks is one page: the overview, the diagram and the routes. A route shows its title and files; a click on it, or on its node in the diagram, opens its text and flowchart, then what was done in each file, with the file and its key code below. A click on a file or its code opens the diff of that file in place, under what the routes say about it; the page stays where it is, and a second click closes the file.

A guide with blocks starts with the overview, the diagram of the blocks and their cards. A click on a card or on a node of the diagram opens the page of that block: its summary, its diagram and only its routes. The title of the guide at the top of the page leads back to the place you left.

The diff of a file shows each change with three unchanged lines around it and folds the rest of the unchanged code. When only a part of the changes belongs to the open route, the tab folds the changes of the other routes too. A separator such as **27 строк других маршрутов** stands in their place and says how many added and removed lines of other routes it hides. **Файлы** shows the changes of all routes.

A click on a separator opens the lines it hides, and closing the file folds them again. Only a separator of more than 100 unchanged lines opens in parts: a click on its label opens 100 lines at each end that borders on shown code, an arrow opens 100 lines at one end, and Shift+click on the label opens all of them.

The buttons above the code wrap long lines and switch between one column and two: the old code on the left, the new code on the right. Two columns are the default where the code is at least 760 px wide; your choice is kept in the browser.

Drag the edge of a list to change its width; the button at the top left of the code hides the list and brings it back.

### Mark what is read

Tick **Прочитано** next to a file when you have read it; nothing is marked by itself. The tick also closes the file if it is open, and a second click takes the mark off. A mark belongs to one file in one route of one guide, so a file shared by two routes is marked in each of them and counts twice in the progress. The cards of blocks and routes show how many lines were added and removed and how many files are read.

In **Файлы** the same checkbox marks the file in all its routes at once, or takes all these marks off. The list shows `✓` next to a file that is read in all its routes, and `1/3` next to one that is read in one route of three. It hides the files that are read; **Показать прочитанное** brings them back.

The tab opens the latest guide with something left to read. It does not list guides that are read, merged into their base or left without a worktree; ask the agent to show one, and it answers with the card.

When the code or the guide changes, the tab says so and keeps the screen as it is until **Обновить** is pressed. Steps and read marks then move with their code. If lines of a route in a file were edited, added or deleted, the file is unread in that route again and is labelled **изменён** there. Its marks in the other routes stay. Changes that no step contains are in **Не разложено** at the end of the guide, below the routes or the cards of the blocks.

Select any text or code and press **Add to chat** to quote it in the message to the agent. The quote of code is a git patch with the path and the line numbers, and several quotes add up in one draft. In two columns a selection stays in its column, and the quote holds the lines of that column. Folded lines inside the selection are left out of the quote.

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

| Directory                         | Holds                                                                                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain`                      | Guides, blocks, routes, steps, pieces of code and the rules they follow                                                                                                                     |
| `src/application`                 | What can be done with a guide, and the interfaces it needs: storage, diffs, read marks, time                                                                                                |
| `src/infrastructure`              | SQLite storage on Drizzle, reading diffs with git, calls to the machine that holds the worktree                                                                                             |
| `src/cli`                         | The `bb diff-guide` commands                                                                                                                                                                |
| `src/rpc`                         | What the tab asks of the server                                                                                                                                                             |
| `src/tab`                         | The side panel tab: `state` loads and tracks reading, `diff` chooses the lines to show and to fold, `highlight` colors the code, `diff-viewer` draws the diff, `diagram` draws the diagrams |
| `skills`                          | How an agent writes a guide                                                                                                                                                                 |
| `server.ts`, `host.ts`, `app.tsx` | Put the parts together                                                                                                                                                                      |

`src/tab/diff-viewer` draws the diff itself: it wraps the lines, computes the height and the top of every row, and draws only the rows near the screen. The rest of the tab works with the plugin's own types.
