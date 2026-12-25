"""Harbor agent: has the texts of a prepared guide written by a skill.

The skill runs on the host under the login of the host, in a copy of the repository from the container. The result goes
back into the container. One fresh agent writes the texts, then a judge and a writer take turns until every text passes, three rounds at most.
"""

import asyncio
import json
import pathlib
import shutil
import tempfile

from claude import GIT, READING, ask
from harbor.agents.base import BaseAgent

HARNESS = pathlib.Path(__file__).resolve().parent

BRIEF = """You are the author of a guide to a diff. The diff is read, the routes and their steps are created and the guide exists; what is missing is its texts. Follow the skill in {skill}:

1. Write the titles of the routes and the overview by section 3 of author.md: `bb diff-guide route update <id> --title`, `bb diff-guide update --overview`.
2. Be the writer of all the routes yourself: {skill}/route-writer.md.

Stop there: another agent judges the texts. `bb diff-guide show` prints the guide.

{case}"""

JUDGE = """You judge the texts of a guide to a diff. Follow {skill}/judge.md. `bb diff-guide show` prints the guide.
Your texts: {texts}
End with a line that holds only PASS when all of them pass, or only FAIL.

{case}"""

REWRITE = """You write the texts of a part of a guide to a diff. Follow {skill}/route-writer.md; titles and the overview follow section 3 of {skill}/author.md. `bb diff-guide show` prints the guide.
Rewrite: the texts that failed in this verdict, with the words and the reason of the judge:
{verdict}

{case}"""

ROUNDS = 3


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
        texts = "all of the guide"
        for round in range(1, ROUNDS + 1):
            verdict = await self.step(f"judge-{round}", JUDGE.format(skill=work / "skill", texts=texts, case=case), work)
            if verdict.rstrip(" *`\n").endswith("PASS"):
                return
            await self.step(f"rewrite-{round}", REWRITE.format(skill=work / "skill", verdict=verdict, case=case), work)
            texts = f"the ones named in this earlier verdict, which have been rewritten since:\n{verdict}\n"

    async def step(self, name, prompt, work):
        env = {"PATH": f"{work}/bin:/usr/local/bin:/usr/bin:/bin:{pathlib.Path.home()}/.local/bin", "GUIDE_FILE": str(work / "guide.json")}
        allowed = (*GIT, "Bash(bb diff-guide:*)")
        answer = await asyncio.to_thread(ask, prompt, self.model_name, None, work / "app", [work / "skill"], READING, allowed, env, 1500)
        (self.logs_dir / f"{name}.json").write_text(json.dumps(answer, ensure_ascii=False, indent=1))
        shutil.copy(work / "guide.json", self.logs_dir / f"guide-after-{name}.json")
        return answer["result"]
