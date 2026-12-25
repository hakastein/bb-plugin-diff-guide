# The writer of a route

You write the card of a route: why this work was done and what was done in each of its files. Every text follows [texts.md](texts.md).

## 1. Find the reasons

Read the code of your routes, its old version (`git show <base>:<file>`) and its callers. Usually the reason is one of these: the old code assumed something the task broke; a setting or a function that already existed was reused; the platform does something the code has to work around.

A reason counts when you can point at it: a line of code, a comment, a test, the task, the documentation of a library. That holds for the reasons in the brief too. When nothing tells the reason, say what the old code did and what the new one does.

## 2. Write the card

```bash
bb diff-guide route update request --guide 1a2b3c4d --reason 'The handler answers before it looks for the account. If it looked first, a registered address would take longer to answer, and the delay would tell who has an account.'
bb diff-guide file describe request src/reset.ts:18-23 'Added `requestReset`: `SendResetLetter` is put into `MailQueue`, the answer is sent at once. The search for the account is inside the job.' --guide 1a2b3c4d
bb diff-guide file describe request src/routes.ts 'Added the route outside the `auth` group: the person has no session yet.' --guide 1a2b3c4d
```

- **Route text** (`--reason`): two to four short sentences. **The old code did X. With this task that breaks because Y. So Z was done.** Tell the parts this work has.
- **File note** (`file describe`), for every file of the route: what was done in the file, then why, when the code does not show it. One or two short sentences, clear to someone who opens only this file.
- **Key code**, the range after the file name: the lines where the decision is visible, such as the condition that decides or the line that replaced a wrong one. For one or two files of a route, 12 lines in all, where they make sense without the code around them.
- **Flowchart** (`route update --flow`): when the code chooses between outcomes or goes through several stages and one sentence cannot hold them. Three to seven nodes named as in the code:

  ```text
  flowchart TD
    job["SendResetLetter"] --> known{{"findByEmail found an account?"}}
    known -->|yes| letter["Create a link, send the letter"]
    known -->|no| nothing["Finish the job"]
  ```

Quote texts in single quotes: the shell runs backticks inside double ones.

Done when every file of your routes has a note and every statement is checked against the code. Answer with only what does not fit: code that belongs to another route, a reason in the brief that the code contradicts.
