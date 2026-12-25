"""Judges the texts of a guide by rubric.md. Prints JSON: a verdict per text by the majority of the votes."""

import argparse
import concurrent.futures
import json
import pathlib
import random
import re
import sys
from subprocess import TimeoutExpired

from claude import array, ask

RUBRIC = pathlib.Path(__file__).resolve().parents[2] / "skills/diff-guide/checks/language.md"
BATCH = 6
LONGEST = 3
DEFINED = re.compile(r"(?:Добавлен|Введ[её]н)\w*[^.:]*`[^`]+`: (?:он|она|оно|они)\b")

ANSWER = """
You get a JSON list of texts, unrelated to each other. Judge each one on its own.
Answer with a JSON array only, one object per text, in the order of the input:
{"id": "<id>", "why": "<one sentence>", "quote": "<the words that fail, or empty>", "rule": <number of the rule, or 0>, "verdict": "pass" | "fail"}
"""


def judge_batch(batch, model):
    texts = [{k: t[k] for k in ("id", "kind", "title", "file", "text") if t.get(k)} for t in batch]
    for i, text in enumerate(texts):
        text["id"] = str(i + 1)
    for attempt in range(3):
        try:
            answer = array(ask(json.dumps(texts, ensure_ascii=False, indent=1), model, RUBRIC.read_text() + ANSWER)["result"])
            by_id = {str(a["id"]): a for a in answer}
            return {t["id"]: by_id[str(i + 1)] for i, t in enumerate(batch)}
        except (ValueError, KeyError, RuntimeError, TimeoutExpired) as error:
            last = error
    raise RuntimeError(f"the judge gave no verdicts: {last}")


def failed(verdict):
    return verdict["fails"] * 2 > verdict["votes"]


def card_passes(verdicts):
    """One text may fail by a split vote: the judge splits on about one accepted text in ten."""
    bad = [v for v in verdicts if failed(v)]
    return len(bad) < 2 and all(v["fails"] < v["votes"] for v in bad)


def judge(texts, model="sonnet", votes=3, parallel=3):
    batches = []
    for vote in range(votes):
        order = list(texts)
        random.Random(vote).shuffle(order)
        batches += [order[i : i + BATCH] for i in range(0, len(order), BATCH)]
    given = {t["id"]: [] for t in texts}
    with concurrent.futures.ThreadPoolExecutor(parallel) as pool:
        for answers in pool.map(lambda b: judge_batch(b, model), batches):
            for id, answer in answers.items():
                given[id].append(answer)
    verdicts = []
    for text in texts:
        fails = [a for a in given[text["id"]] if a["verdict"] != "pass"]
        shown = fails[0] if fails else given[text["id"]][0]
        verdict = {**text, "fails": len(fails), "votes": votes} | {k: shown.get(k) for k in ("rule", "quote", "why")}
        sentences = len(re.findall(r"[.!?…](?=\s|$)", text["text"]))
        if text["kind"] != "overview" and sentences > LONGEST:
            verdict |= {"fails": votes, "rule": 4, "quote": "", "why": f"{sentences} sentences"}
        if DEFINED.search(text["text"]):
            verdict |= {"fails": votes, "rule": 4, "quote": DEFINED.search(text["text"])[0], "why": "the new element is defined, not put to use"}
        verdicts.append(verdict | {"verdict": "fail" if failed(verdict) else "pass"})
    return verdicts


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--model", default="sonnet")
    args.add_argument("--votes", type=int, default=3)
    args = args.parse_args()
    print(json.dumps(judge(json.load(sys.stdin), args.model, args.votes), ensure_ascii=False, indent=1))
