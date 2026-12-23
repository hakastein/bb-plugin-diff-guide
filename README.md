# Diff Guide

A bb plugin for reviewing a branch before its pull request is opened. An agent writes a guide to the diff, the plugin checks that the guide covers every changed line.

A guide is an overview and routes made of steps. Each step shows one or more pieces of the diff. The diff covers everything since the worktree forked from its base: commits, uncommitted edits and untracked files.

The specification is in [issue #1](https://github.com/hakastein/bb-plugin-diff-guide/issues/1).

## Install

```bash
bb plugin install https://github.com/hakastein/bb-plugin-diff-guide
```

## Write a guide

```bash
bb diff-guide create "Password reset" --base main     # prints the changed lines to place
bb diff-guide update --overview "Adds password reset by email."
bb diff-guide route create request "Requesting a reset"
bb diff-guide step create request "The endpoint" src/reset.ts:10-42,50 --note "Answers the same for unknown emails"
bb diff-guide step update request/1 src/reset.ts:10-60   # fixes one step, the rest stays
bb diff-guide unplaced                                # what is left
bb diff-guide publish                                 # checks everything against the current code
```

A piece is `file:10-42,50` for new lines, `file:old:8-9` for removed ones and `file` for the whole file. New lines bring along the removed lines shown inside or next to them.

Commands work on the latest guide of the current thread; `--guide <id>` picks another. They print YAML. `bb diff-guide --help` lists them all.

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

| Directory              | Holds                                                                                           |
| ---------------------- | ----------------------------------------------------------------------------------------------- |
| `src/domain`           | Guides, routes, steps, pieces of code and the rules they follow                                 |
| `src/application`      | What can be done with a guide, and the interfaces it needs: storage, diffs, time                |
| `src/infrastructure`   | SQLite storage on Drizzle, reading diffs with git, calls to the machine that holds the worktree |
| `src/cli`              | The `bb diff-guide` commands                                                                    |
| `server.ts`, `host.ts` | Put the parts together                                                                          |
