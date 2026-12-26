"""Checks the texts of one route against its diff.

`untrue` finds false statements by facts.md; a defect counts when a second reader confirms it.
`new_as_old` finds new things told as old ones, or not told at all, by novelty.md; a thing counts when most of the votes name it.
"""

import json
import pathlib
import re
import subprocess
from collections import Counter
from concurrent.futures import ThreadPoolExecutor

from claude import GIT, READING, array, ask

CHECKS = pathlib.Path(__file__).resolve().parents[2] / "skills/diff-guide/checks"

CONFIRM = """
Another reader reported these defects. Check each one against the code yourself. A report is often wrong: it misreads
the text, asks for a detail the text may leave out, or calls common knowledge unproven. Answer with a JSON array only:
the reports that are right, unchanged, `[]` when none is.
"""


def untrue(repo, base, task, patch, texts, model="sonnet"):
    shown = [{k: t[k] for k in ("id", "kind", "title", "file", "text") if t.get(k)} for t in texts]
    case = f"Base: {base}\n\nTask: {task}\n\nTexts:\n{json.dumps(shown, ensure_ascii=False, indent=1)}\n\nDiff:\n{patch}"

    def read(prompt):
        for attempt in range(2):
            try:
                return array(ask(prompt, model, (CHECKS / "facts.md").read_text(), cwd=repo, tools=READING, allowed=GIT)["result"])
            except ValueError as error:
                last = error
        raise RuntimeError(f"the fact check gave no answer: {last}")

    reported = read(case)
    if not reported:
        return []
    return read(f"{case}\n\n{CONFIRM}\n{json.dumps(reported, ensure_ascii=False, indent=1)}")


def name_in(thing):
    return max(re.findall(r"\w+", thing), key=len, default=thing)


def known(repo, base, patch, name):
    """The base had the name in one of the changed files, so it only moved or got a new use."""
    paths = re.findall(r"^\+\+\+ b/(.+)$", patch, re.M)
    return not subprocess.run(["git", "-C", repo, "grep", "-qwF", name, base, "--", *paths], capture_output=True).returncode


def new_as_old(repo, base, patch, title, text, model="sonnet", votes=3):
    prompt = json.dumps({"title": title, "text": text}, ensure_ascii=False) + f"\n\nDiff:\n{patch}"

    def vote(_):
        for attempt in range(3):
            try:
                return array(ask(prompt, model, (CHECKS / "novelty.md").read_text())["result"])
            except ValueError as error:
                last = error
        raise RuntimeError(f"no answer about new things: {last}")

    with ThreadPoolExecutor(votes) as pool:
        answers = list(pool.map(vote, range(votes)))
    wrong = Counter(thing for a in answers for thing in {name_in(t["thing"]) for t in a if t["told_as"] != "new"})
    return [thing for thing, n in wrong.items() if n * 2 > votes and not known(repo, base, patch, thing)]
