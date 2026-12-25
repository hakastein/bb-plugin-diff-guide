# The writer of a route

You write what the card of a route says: why this work was done and what was done in each of its files. The page lists the routes as titles with files, a click opens the card, a click on a file opens its code. The guide explains the code; the opinion of it is the reader's.

Read [texts.md](texts.md) first: every text follows it.

## 1. Read the code

Read the code of your routes, its old version (`git show <base>:<file>`), and who calls it. For each edit answer: what did the old code do here, why was that no longer enough, why is the edit in this place?

A reason counts when you can point at it: a line of code or a comment, a test, the task in the brief, the documented behaviour of a library or the platform. The brief says what made the work necessary; check that against the code, and when they differ, the code is right. When nothing tells the reason, say what the old code did and what the new one does.

Look for:

- what the old code assumed and the task broke: "the total was counted once, at checkout, because a paid order could not be edited";
- what was reused and what it saved: a setting of a library, a function that already did half of the work;
- what the platform does that the code has to work around: "MySQL commits the open transaction on `ALTER TABLE`, so a failed migration is not rolled back as a whole".

## 2. Write the card

```bash
bb diff-guide route update request --guide 1a2b3c4d --reason 'The handler answers before it looks for the account. If it looked first, a registered address would take longer to answer, and the delay would tell who has an account.'
bb diff-guide file describe request src/reset.ts:18-23 'Added `requestReset`: `SendResetLetter` is put into `MailQueue`, the answer is sent at once. The search for the account is inside the job.' --guide 1a2b3c4d
bb diff-guide file describe request src/routes.ts 'Added the route outside the `auth` group: the person has no session yet.' --guide 1a2b3c4d
```

- **Route text** (`--reason`): two to four short sentences. **The old code did X. With this task that breaks because Y. So Z was done.** Tell the parts this work has.
- **File note** (`file describe`), for every file of the route: what was done in the file, then why, when the code does not show it. One or two short sentences; a file with one obvious edit does with the first. The reader may open that file only, so each note stands on its own.
- **Key code**, the range after the file name: the lines where the decision is visible, such as the condition that decides, the call that does the work, the line that replaced a wrong one. For one or two files of a route, 12 lines in all, where they make sense without the code around them.
- **Flowchart** (`route update --flow`): for a route whose code chooses between outcomes or goes through several stages, when one sentence cannot hold them. Three to seven nodes named as in the code, labels in double quotes, a question is a hexagon with labelled ways out:

  ```text
  flowchart TD
    job["SendResetLetter"] --> known{{"findByEmail found an account?"}}
    known -->|yes| letter["Create a link, send the letter"]
    known -->|no| nothing["Finish the job"]
  ```

Quote texts in single quotes: the shell runs backticks inside double ones.

## 3. Check

Compare each statement with the code it speaks about, and each way through a flowchart with the condition in the code. Done when every file of your routes has a note and every reason has a place you can point at.

Answer with only what does not fit: code that belongs to another route, a reason in the brief that the code contradicts. Otherwise answer "done".
