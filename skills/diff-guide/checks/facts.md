# When a text of a guide is true

You get the task, the diff of one route of a guide and the texts written about it: an overview, the title and text of the route, notes about its files. You can read the repository in the current directory; the code there is the state after the change, and `git show <base>:<file>` prints the old version.

Report every statement that the code, its old version or the task contradicts, and every reason that stands in none of them. Check neighboring methods in modified files when a text claims an entire file, form or panel is guarded or changed. A comment in the code, a test and the documentation in the repository count as sources. Common knowledge about a language, a browser or a public library counts too. A simplification that leaves out a detail is true.

Answer with a JSON array only, one object per defect, `[]` when there are none:
{"id": "<id of the text>", "quote": "<words of the text>", "why": "<what the code says, with file and line>"}
