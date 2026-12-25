"""Harbor verifier: a trial passes when the texts are complete, true and written in the language of the rubric."""

import asyncio
import json
import pathlib
import subprocess
import tempfile

import facts
from harbor.models.verifier.result import VerifierResult
from harbor.verifier.base import BaseVerifier
from judge import card_passes, judge


def texts_of(guide):
    """The texts of every card, the overview with the first one."""
    cards = {}
    for route in guide["routes"]:
        title = route.get("title", "")
        cards[route["id"]] = [
            {"id": f"{route['id']}/title", "kind": "title of a route", "text": title},
            {"id": route["id"], "kind": "route", "title": title, "text": route.get("reason", "")},
        ]
        cards[route["id"]] += [
            {"id": f"{route['id']}/{f['path']}", "kind": "note", "title": title, "file": f["path"], "text": f.get("note", "")}
            for f in route["files"]
        ]
    first = guide["routes"][0]["id"]
    cards[first].insert(0, {"id": "overview", "kind": "overview", "title": guide["title"], "text": guide.get("overview", "")})
    return cards


def grade(repo, guide, task):
    cards = texts_of(guide)
    report = {"missing": [t["id"] for card in cards.values() for t in card if not t["text"].strip() and t["kind"] != "route"]}
    written = {id: [t for t in card if t["text"].strip()] for id, card in cards.items()}
    verdicts = {v["id"]: v for v in judge([t for card in written.values() for t in card])}
    report["texts"] = list(verdicts.values())
    report["language"] = {id: card_passes([verdicts[t["id"]] for t in card]) for id, card in written.items()}
    report["untrue"], report["new_as_old"] = {}, {}
    for route in guide["routes"]:
        id = route["id"]
        paths = [f["path"] for f in route["files"]]
        patch = subprocess.run(["git", "-C", repo, "diff", "--no-renames", guide["base"], "HEAD", "--", *paths], capture_output=True, text=True, check=True).stdout
        report["untrue"][id] = facts.untrue(repo, guide["base"], task, patch, written[id]) if written[id] else []
        report["new_as_old"][id] = facts.new_as_old(repo, guide["base"], patch, route.get("title", ""), route["reason"]) if route.get("reason") else []
    report["passed"] = not report["missing"] and all(report["language"].values()) and not any(report["untrue"].values()) and not any(report["new_as_old"].values())
    return report


class Verifier(BaseVerifier):
    async def verify(self):
        with tempfile.TemporaryDirectory(prefix="guide-") as made:
            work = pathlib.Path(made)
            await self.environment.download_dir("/app", work / "app")
            await self.environment.download_file("/guide/guide.json", work / "guide.json")
            guide = json.loads((work / "guide.json").read_text())
            report = await asyncio.to_thread(grade, str(work / "app"), guide, self.task.instruction)
        out = pathlib.Path(self.trial_paths.verifier_dir)
        out.mkdir(parents=True, exist_ok=True)
        (out / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1))
        (out / "guide.json").write_text(json.dumps(guide, ensure_ascii=False, indent=1))
        rewards = {
            "reward": int(report["passed"]),
            "language": int(all(report["language"].values())),
            "true": int(not any(report["untrue"].values())),
            "new_told_as_new": int(not any(report["new_as_old"].values())),
        }
        (out / "reward.json").write_text(json.dumps(rewards))
        return VerifierResult(rewards=rewards)
