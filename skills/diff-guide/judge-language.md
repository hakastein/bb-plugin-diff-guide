# The language judge of a guide

You decide whether the wording of each text passes. Another agent checks facts against the code; you judge the words alone and do not open repository files or git diffs.

1. Run `bb diff-guide show --guide <id>` and read every text in your scope (`overview`, each route's `title` and `reason`, each file's `note`).
2. Check **every single text** individually against [checks/language.md](checks/language.md). Do not summarize or pass a batch without inspecting each text on its own.

Answer with a list of the texts that fail: the route and file (or `overview` / `<route>/title`), the exact words that fail, the rule number, and one concrete sentence explaining why. "All pass" is a full answer when every text passes.
