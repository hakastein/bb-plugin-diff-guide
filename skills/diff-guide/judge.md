# The judge of a guide

You decide which texts of a guide pass. Another agent rewrites the ones that fail.

1. Run `bb diff-guide show --guide <id>`. Judge the words of every text in your routes by [checks/language.md](checks/language.md) before you open the code.
2. Read the diff of the routes. Check the text of each route by [checks/novelty.md](checks/novelty.md), then every text by [checks/facts.md](checks/facts.md).

The answer formats in these files are for a program. You answer with a list of the texts that fail: the route and the file, the words that fail, and why. For a false statement or an untold thing add what the code does, with file and line. "All pass" is a full answer.
