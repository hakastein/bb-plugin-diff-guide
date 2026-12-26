"""Harbor agent: has the texts of a prepared guide written by a skill.

The skill runs on the host under the login of the host, in a copy of the repository from the container. The result goes
back into the container. One fresh agent writes the texts, then separate language and facts judges and a writer take
turns until every text passes, three rounds at most.
"""

import asyncio
import json
import pathlib
import shutil
import tempfile

from claude import GIT, READING, array, ask
from harbor.agents.base import BaseAgent

HARNESS = pathlib.Path(__file__).resolve().parent

BRIEF = """You are the author of a guide to a diff. The diff is read, the routes and their steps are created and the guide exists; what is missing is its texts. Follow the skill in {skill}:

1. Write the titles of the routes and the overview by section 3 of author.md: `bb diff-guide route update <id> --title`, `bb diff-guide update --overview`.
2. Be the writer of all the routes yourself: {skill}/route-writer.md.

Stop there: separate judges check the texts. `bb diff-guide show` prints the guide.

{case}"""

LANG_JUDGE_ANSWER = """
You get a JSON list of texts from one guide. Judge EVERY text individually by the rules above.
Answer with a JSON array only, one object per text, in the exact order of the input:
[{"id": "<id>", "verdict": "pass" | "fail", "rule": <number or 0>, "quote": "<failing words or empty>", "why": "<one concrete sentence>"}]
"""

FACTS_JUDGE = """You judge ONLY factual accuracy and novelty of a guide's texts. Follow {skill}/judge-facts.md. `bb diff-guide show` prints the guide.
Your texts: {texts}
End with a line that holds only PASS when there are no defects, or only FAIL.

{case}"""

REWRITE = """You write the texts of a part of a guide to a diff. Follow {skill}/route-writer.md; titles and the overview follow section 3 of {skill}/author.md. `bb diff-guide show` prints the guide.
Rewrite: the texts that failed in these verdicts, with the words and the reason of the judges:
{verdict}

{case}"""

ROUNDS = 3


def guide_texts(guide):
    items = []
    if guide.get("overview", "").strip():
        items.append({"id": "overview", "kind": "overview", "title": guide.get("title", ""), "text": guide["overview"]})
    for route in guide["routes"]:
        rid = route["id"]
        title = route.get("title", "")
        items.append({"id": f"{rid}/title", "kind": "title of a route", "text": title})
        if route.get("reason", "").strip():
            items.append({"id": rid, "kind": "route", "title": title, "text": route["reason"]})
        for file in route["files"]:
            items.append({"id": f"{rid}/{file['path']}", "kind": "note", "title": title, "file": file["path"], "text": file.get("note", "")})
    return items


class Writer(BaseAgent):
    def __init__(self, *args, skill, **kwargs):
        super().__init__(*args, **kwargs)
        self.skill = pathlib.Path(skill).resolve()

    @staticmethod
    def name():
        return "guide-writer"

    def version(self):
        return self.skill.name

    async def setup(self, environment):
        pass

    async def run(self, instruction, environment, context):
        with tempfile.TemporaryDirectory(prefix="guide-") as made:
            work = pathlib.Path(made)
            await environment.download_dir("/app", work / "app")
            await environment.download_file("/guide/guide.json", work / "guide.json")
            shutil.copytree(self.skill, work / "skill")
            (work / "bin").mkdir()
            shutil.copy(HARNESS / "bb", work / "bin/bb")
            guide = json.loads((work / "guide.json").read_text())
            routes = "\n".join(f"- `{r['id']}`: {', '.join(f['path'] for f in r['files'])}" for r in guide["routes"])
            case = f"Worktree: the current directory. Base: `{guide['base']}`. Language of the texts: Russian.\nRoutes and their files, in order:\n{routes}\n\nTask: {instruction}"
            await self.step("write", BRIEF.format(skill=work / "skill", case=case), work)
            await self.until_green(case, work)
            await environment.upload_file(work / "guide.json", "/guide/guide.json")

    async def until_green(self, case, work):
        texts_desc = "all of the guide"
        target_ids = None
        for round in range(1, ROUNDS + 1):
            guide = json.loads((work / "guide.json").read_text())
            all_items = guide_texts(guide)
            to_judge = all_items if target_ids is None else [item for item in all_items if item["id"] in target_ids]
            lang_verdicts, facts_verdict = await asyncio.gather(
                self.judge_language(f"judge-language-{round}", to_judge, work),
                self.step(f"judge-facts-{round}", FACTS_JUDGE.format(skill=work / "skill", texts=texts_desc, case=case), work),
            )
            lang_fails = [v for v in lang_verdicts if v.get("verdict") != "pass"]
            facts_ok = facts_verdict.rstrip(" *`\n").endswith("PASS")
            if not lang_fails and facts_ok:
                return
            parts = []
            if lang_fails:
                lines = [f"- [LANGUAGE rule {v.get('rule')}] `{v['id']}`: quote={v.get('quote')!r} — {v.get('why')}" for v in lang_fails]
                parts.append("Language defects:\n" + "\n".join(lines))
            if not facts_ok:
                parts.append("Facts and novelty defects:\n" + facts_verdict)
            verdict = "\n\n".join(parts)
            await self.step(f"rewrite-{round}", REWRITE.format(skill=work / "skill", verdict=verdict, case=case), work)
            texts_desc = f"the ones named in these earlier verdicts, which have been rewritten since:\n{verdict}\n"
            target_ids = None if not facts_ok else {v["id"] for v in lang_fails}

    async def judge_language(self, name, items, work):
        rubric = (work / "skill/checks/language.md").read_text() + LANG_JUDGE_ANSWER
        answer = await asyncio.to_thread(ask, json.dumps(items, ensure_ascii=False, indent=1), self.model_name, rubric, None, (), (), (), None, 600)
        (self.logs_dir / f"{name}.json").write_text(json.dumps(answer, ensure_ascii=False, indent=1))
        return array(answer["result"])

    async def step(self, name, prompt, work):
        env = {"PATH": f"{work}/bin:/usr/local/bin:/usr/bin:/bin:{pathlib.Path.home()}/.local/bin", "GUIDE_FILE": str(work / "guide.json")}
        allowed = (*GIT, "Bash(bb diff-guide:*)")
        answer = await asyncio.to_thread(ask, prompt, self.model_name, None, work / "app", [work / "skill"], READING, allowed, env, 1500)
        (self.logs_dir / f"{name}.json").write_text(json.dumps(answer, ensure_ascii=False, indent=1))
        shutil.copy(work / "guide.json", self.logs_dir / f"guide-after-{name}.json")
        return answer["result"]
