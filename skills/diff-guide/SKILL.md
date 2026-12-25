---
name: diff-guide
description: Write a guide that tells what was changed in the code of a branch and what for, step by step, in bb's side panel. Use when the user asks for a guide to a diff or to tests written before the code, wants a guide updated after code changes, or asks to show an earlier guide. The guide explains the changes; it is not a code review.
---

# Diff guide

**A guide answers one question: what was changed in the code, and what for.**

Every edit has a **reason**: the task asked for it, or another edit made it necessary. The guide leads from reason to reason and shows under each one the code that was changed for it. The person reads the reason, looks at the code and sees for themselves that the one follows from the other.

The person does the review. The guide, the messages between agents and the answer in the chat tell what was changed and why; the opinion of the code is the person's.

- The **overview** states the task and what follows from it.
- A **route** is one reason with all the code changed for it.
- A **step** is one edit, shown whole.

Every changed line belongs to at least one step, so the person who walks all routes has seen the whole change.

Go from the request to a published guide without questions. Name your choice of worktree and base in the final answer; one command changes them.

`bb diff-guide --help` and `bb diff-guide <command> --help` describe the commands, the notation of pieces and the limits.

## Who does what

- **The agent of the chat** knows the reasons: it got the task and made the edits. It finds the work and collects the reasons (section 1), then checks the guide and hands it over (section 6). It shows an earlier guide by itself.
- **A fresh subagent** writes the guide, a new one as well as an update (sections 2 to 5, or "Updating a guide"). It meets the code for the first time, like the person, so it notices what needs explaining.

## 1. Find the work and collect the reasons

- **Worktree**: the checkout this chat has been changing. It can differ from the current directory; pass it as `--worktree`. A chat without changes means the current directory.
- **Base**: the target branch of the open pull request; without one, the branch the work was forked from, usually the default branch. Use the remote-tracking name (`origin/main`) when there is a remote; in a fork, the remote the pull request goes to.
- **Earlier guide**: when `bb diff-guide list` has an unmerged guide for this worktree, update it unless the user wants another kind of guide.

**Reasons**: go through the changed files and write down what each was changed for. Take it from where it was said or seen:

- the task in the user's words, the issue, the pull request, the commit messages;
- what was known about the old code before the work: "the selection code was written for one column" explains a dozen edits at once;
- what went wrong on the way: the attempt that was not enough and what was seen when it ran.

Code written in another chat has its reasons there: `bb thread search` finds it. The list is ready when each changed file has a reason or the words "reason unknown".

### Brief the subagent

Start it with an empty context, not as a fork of the chat, and wait for its answer. The brief holds only this:

- the task in these words: "Write a guide that tells what was changed in this code and what for. It is not a review: the person does the review.";
- the path of this file and the sections to follow;
- the worktree and the base, or the id of the guide to update;
- the language of the chat and what the user asked for in their own words;
- the reasons, each with the files it concerns and where it is known from. The layout of the guide is the subagent's work.

It answers with the link `publish` printed, the routes with their sizes and, for an update, what changed in the guide.

## 2. Find the reason of every edit

The diff is everything since the fork from the base: commits, uncommitted edits and untracked files. Read all of it with the unchanged code around it, and the old version of what was changed.

For each edit answer three questions: how it was, how it is, what would be wrong without it. The brief gives the reasons; the code confirms them. When the code says otherwise, the code is right. An edit the brief does not explain gets its reason from the code: a caller that needs it, a comment, a test. When nothing tells it, the guide says that the reason is not known. What a person wanted or found inconvenient comes from the brief alone; the code cannot tell it.

You are ready when every edit hangs on a reason, and every reason hangs on the task or on another reason.

## 3. Lay out the routes

Write the list of reasons with their files before running commands.

- **The first route does what the task asked for**, even when it is the smallest. It shows the edit without which the rest would not exist.
- **The next routes follow from it**, in the order the person would ask: this is on now, so what stopped working, and what had to change because of that? What has its own reason comes after them.
- **Code with one reason stays together** across files. Two reasons in one topic are two routes.
- **A step is one edit shown whole**: the entire new function or the entire changed block, about a screen. Pieces of several files share a step when they are one edit, such as a value passed through them. A long new file is split at its functions.
- **A file is opened once in a route.** Come back to it in another route when the code there has another reason. A function changed for two reasons is shown whole in the first, and the note names the second.
- **Inside a route, follow the call from the entry point**: the button, the endpoint or the command, then what it calls. Types, schemas, settings and shared helpers go right before the step that uses them.
- **A route is one sitting**: aim at 200 changed lines, 400 is the limit. A larger reason is made of smaller ones; give each a route.
- **Tests go with the reason they confirm**, after the code, or before it when they tell the rules more briefly than the code does. When they would push the route over the limit, give them a route of their own right after it.
- **Documentation goes last in the route** whose behaviour it describes.
- **Mechanical changes** go to the single `mechanical` route: import edits in existing files, renames, calls adjusted to a new signature, lock files, generated code, formatting. The imports of a new file stay with its first step. Code that decides anything goes to a main route, however short.

## 4. Write the texts

Write in the language of the chat, in short plain sentences, the way you would tell a colleague at your desk. The person should understand the text before seeing the code.

- **Overview**: what was asked for and what people get, then how the rest of the change follows from it. Two to four sentences; the routes with their reasons are listed next to it.
- **Route title**: what was done, as an action: "Accept a link only once".
- **Route reason** (`--reason`): how it was, what was wrong with that, how it is now. Two to four sentences.
- **Step title**: what this edit changes, as an action.
- **Step note** (`--note`): what this edit gives to the reason of its route, when the title does not say it.

Say what happens to the person who uses the program or to the code that calls this one. Name a function or a file when the reader has to find it on the screen. A fact about a library, a browser or a data format earns its place when the edit makes no sense without it; then say what it led to.

| Describes the code                                                                  | Tells the change                                                                                                                                                         |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Title: "The `used_at` column"                                                       | Title: "Remember when a link was used"                                                                                                                                   |
| Note: "`consume()` runs an UPDATE with `used_at IS NULL` and returns the row count" | Note: "Two requests at once cannot both use the link: the second finds it already marked"                                                                                |
| Reason: "Tokens are stored in `password_resets` and checked by `ResetService`"      | Reason: "A link from the letter worked any number of times, so an old letter gave access to the account. Now the first use marks the link, and the next one is refused." |

**A diagram** helps when three or more parts of the change call each other or pass data across files, and the texts alone leave the picture unclear. Three to eight nodes; a node that a route covers takes the route's id, an edge says what is passed.

## 5. Build and check the guide

```bash
bb diff-guide create "Password reset" --worktree ~/work/shop --base origin/main --overview 'People who forgot the password can set a new one by a link from a letter.'
bb diff-guide route create request "Send a link by email" --reason 'There was no way back into an account without the password. Now the login page has a form that sends a link.'
bb diff-guide step create request "Accept an address and send the letter" src/reset.ts:10-42 src/routes.ts:8 --note 'Answers the same for unknown addresses, so the form does not reveal who has an account'
bb diff-guide route create rest "Mechanical changes" --kind mechanical
bb diff-guide unplaced
bb diff-guide show
bb diff-guide publish
```

Quote texts in single quotes: the shell runs backticks inside double ones. Take line numbers from the files as they are now. Blank lines and closing brackets count as changed lines, so the ranges of a new file follow one another without gaps: `1-42`, then `43-90`.

Commands work on the latest guide of the chat. When the chat has several guides in work, pass `--guide <id>` to every command.

`unplaced` prints what no step contains. Put each remainder where its reason is; sweeping it into the mechanical route hides code from the person.

**Retell the change before `publish`.** Read only the texts that `show` prints and answer for each changed file: what was changed in it, and what for. Rewrite the text where the answer needs the code or your memory. Then compare each statement with the code of its step. The guide is ready when the texts alone retell the whole change and `unplaced` is empty.

## 6. Hand over

The agent of the chat reads the texts in `bb diff-guide show` and compares them with what it knows: each reason was said or seen in the work, and none is missing. It corrects what is wrong with `route update` or `step update` and publishes again.

Then it says that the guide is ready and puts its link into the answer, on a line of its own and outside of code:

```text
::diff-guide{id="1a2b3c4d"}
```

The chat shows it as a card, and the person opens the guide with a click when they are ready. Add a few lines: the worktree and the base, how many lines and routes. From here the person reads and reviews; answer their questions about the code when they ask.

## Tests written before the code

The diff holds tests and few or no implementations. The reason of a route is the behaviour that is wanted and what it is wanted for:

- A route is one capability, a step is one rule with the tests that state it. Order the rules from the usual case to the edge cases and failures.
- Titles state the rule: "A used link is rejected", not "Test reset 3".
- Fixtures and fakes go right before the first test that uses them.
- The diagram is left for the code to come.

## Updating a guide

The code changed after the guide was written, or the user asks for a different layout. The brief names the reasons of the new edits.

1. Run `bb diff-guide show --guide <id>` and read the diff again. Steps have moved to the current line numbers; `edited: true` marks those whose code was edited after the step was written.
2. Read the code of every edited step and correct its title, note, pieces and the reason of its route where they no longer tell the change. A step without pieces has lost its code: delete it.
3. Place what `unplaced` prints under its reason, or give it a new route. Give a reason to every main route that has none, correct the overview, retell the change as in section 5, then `publish`. The person's open tab offers to update. Answer with what changed in the guide and its link.

Keep the ids and the order of routes that still fit: the person is in the middle of them.

## Showing an earlier guide

The tab hides guides that are read or merged. Find the one the user means in `bb diff-guide list` and answer with its link, `::diff-guide{id="<id>"}`.
