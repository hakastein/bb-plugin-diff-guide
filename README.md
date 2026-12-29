# Diff Guide

A bb plugin that walks a programmer through the code of a branch. An agent writes the guide: the task split into pieces of work, and what was done in each file and why. The person does the review. The plugin checks that the guide covers every changed line.

A guide is an overview and routes made of steps. A route is one piece of work with the code changed for it. The card of a route says what was done in each file and why, and can show the key lines of the diff and a flowchart. Steps say which pieces of the diff belong to the route. When a change consists of several parts, its routes can be grouped into blocks. A block is one part of the change, with a summary and a page that shows only its routes. The diff covers everything since the worktree forked from its base: commits, uncommitted edits and untracked files.

The specification is in [issue #1](https://github.com/hakastein/bb-plugin-diff-guide/issues/1). [Issue #20](https://github.com/hakastein/bb-plugin-diff-guide/issues/20) specifies blocks and read marks.

## Install

```bash
bb plugin install https://github.com/hakastein/bb-plugin-diff-guide
```

## Write a guide

Ask the agent in a chat for a guide to the diff. The plugin brings the [`diff-guide` skill](skills/diff-guide/SKILL.md): the agent finds the worktree and the base of the current work and starts a fresh agent with the task. That agent reads the whole diff and splits it into routes. It groups the routes into blocks when the change has parts that each need an introduction of their own. Other agents write the texts of the routes, judge them and rewrite what fails. The answer holds a card that opens the guide. The skill also covers updates after code changes and earlier guides.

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

Blocks help when the reader needs an introduction to each part of a change before its routes make sense. A guide without them is a flat list of routes. These commands group the routes of a guide, including one that was written flat:

```bash
bb diff-guide block create letter "Sending the letter" --summary "Writes the letter with the link and sends it from the queue."
bb diff-guide route update request --block letter             # moves a route into the block; `route create` takes --block too
bb diff-guide block update letter --title "The letter"        # changes the title, the summary or, with --before, the order
bb diff-guide block delete letter                             # deletes the block, keeps its routes
```

`publish` checks the blocks if the guide has any. Every block needs a summary and at least one route, and every route has to be in a block.

Commands work on the latest guide of the current thread; `--guide <id>` picks another. Only `bb diff-guide delete <id>` always needs the id, which `list` prints, because a deleted guide cannot be restored. Commands print YAML. `bb diff-guide --help` lists them all.

## Read it

Click the guide's card in the chat, or open the **Гайд по диффу** tab in the thread's side panel. The tab has two sections: **Гайд** leads through the routes, and **Файлы** shows every changed file in a folder tree, with a search by name. The color of a file's name says what happened to it: green for a new file, blue for an edited or renamed one, red for a deleted one.

A guide without blocks is one page: the overview and the routes. A route always shows its title, its text, its flowchart and its files. The files are listed by name in three groups, each with its number of changed lines: code, tests and documentation. A click anywhere on a closed route opens its files, each with its whole path: what was done in it, with its key code below. A click on the title or the text of an open route closes it. Files work the same way: a click on a file or its code opens the diff of that file in place, the page stays where it is, and a click on the header closes the file.

The files of a route are grouped into code, tests and documentation. The path decides: `tests/`, `spec/`, `*.test.ts` and `*Test.php` are tests, `docs/` and `*.md` are documentation.

In an open file the texts of the routes stand in the diff, each above the code it is about: the key code of the route in this file, marked with a stripe on the left, or else its longest edit. In a file shared by several routes, other edits of a route carry its title; edits shorter than three lines carry none.

A guide with blocks starts with the overview and the cards of the blocks. A click on a card opens the page of that block: its summary and only its routes. The title of the guide at the top of the page leads back to the place you left.

**Файлы** shows all changed files in one continuous scroll in the order of the folder tree, with a sticky header on each open file. A click on a file's header opens or closes its diff. Clicking a file in the tree jumps to that file and expands it if it is collapsed. As you scroll through the diffs, the tree follows the file on screen. Press Ctrl+F, or Cmd+F on macOS, inside **Файлы** to search shown diff lines across all changed files, including collapsed and offscreen ones, and jump directly to each match.

The diff of a file shows each change with three unchanged lines around it and folds the rest of the unchanged code. When only a part of the changes belongs to the open route, the tab folds the changes of the other routes too. A separator always hides at least three lines of the diff: a shorter run is shown instead. The tab calls a route «этап», so a separator such as **12 строк изменений · 2 других этапа** stands in place of the changes of other routes. It says how many added and removed lines it hides and how many other routes they belong to; the lines of **Не разложено** count as one route. The text of another route and the stripe of its key code appear when you open the separator that hides its code. If the code that the text stands above is not folded, both are there from the start, even when other changes of that route are folded further down. When the key code of the open route is folded, for example because it now belongs to another route, the text of the open route stands above that separator and moves to its code when you open it. **Файлы** shows the changes and the texts of all routes.

A click on a separator opens the lines it hides, and closing the file folds them again. Only a separator of more than 100 unchanged lines opens in parts: a click on its label opens 100 lines at each end that borders on shown code, an arrow opens 100 lines at one end, and Shift+click on the label opens all of them.

The buttons above the code wrap long lines and switch between one column and two: the old code on the left, the new code on the right. Two columns are the default where the code is at least 760 px wide; your choice is kept in the browser.

Drag the edge of a list to change its width; the button at the top left of the code hides the list and brings it back.

### Mark what is read

Tick **Прочитано** next to a file when you have read it; nothing is marked by itself. The tick also closes the file if it is open, and a second click takes the mark off. A mark belongs to one file in one route of one guide, so a file shared by two routes is marked in each of them and counts twice in the progress. The cards of blocks and routes show how many lines were added and removed and how many files are read.

In **Файлы**, ticking **Прочитано** marks the file in all its routes at once and collapses it in place if it is open. A second click takes all those marks off. Read files start collapsed when you open **Файлы**, unless every file is read, in which case all files start open. The folder tree shows how many lines were added and removed in each file, `✓` next to a file that is read in all its routes, and `1/3` next to one that is read in one route of three. It hides read files unless every file is read, and **Показать прочитанное** brings them back.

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

| Directory                         | Holds                                                                                                                                                                                                                                                 |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/domain`                      | Guides, blocks, routes, steps, pieces of code and the rules they follow                                                                                                                                                                               |
| `src/application`                 | What can be done with a guide, and the interfaces it needs: storage, diffs, read marks, time                                                                                                                                                          |
| `src/infrastructure`              | SQLite storage on Drizzle, reading diffs with git, calls to the machine that holds the worktree                                                                                                                                                       |
| `src/cli`                         | The `bb diff-guide` commands                                                                                                                                                                                                                          |
| `src/rpc`                         | What the tab asks of the server                                                                                                                                                                                                                       |
| `src/tab`                         | The side panel tab: `state` loads and tracks reading, `diff` chooses the lines to show and to fold and places the notes, `files` renders the continuous file stream and its in-diff search, `highlight` colors the code, `diff-viewer` draws the diff |
| `skills`                          | How an agent writes a guide                                                                                                                                                                                                                           |
| `server.ts`, `host.ts`, `app.tsx` | Put the parts together                                                                                                                                                                                                                                |

`src/tab/diff-viewer` draws the diff itself. Every shown line is in the page, and the browser does the wrapping and the layout. The lines are drawn in chunks of 50 rows of the diff, and a chunk gets its colors and the marks on changed words when it first comes near the screen. The viewer also draws the texts of the routes between the lines. The rest of the tab works with the plugin's own types.
