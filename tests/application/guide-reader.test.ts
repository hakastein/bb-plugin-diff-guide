import { expect, it } from "vitest";
import { GuideDiffs } from "../../src/application/guide-diffs";
import { GuideReader, isFinished } from "../../src/application/guide-reader";
import type { DiffReader } from "../../src/application/ports";
import type { WorktreeDiff } from "../../src/domain/diff";
import type { FileMarks } from "../../src/domain/read-lines";
import { changedFile, createGuide, diffOf, newFile, NOW } from "../builders";
import { FixedReadMarks, InMemoryGuideRepository } from "./fakes";

/** Worktrees by their path; reading any other one fails. */
function openReader(worktrees: Record<string, WorktreeDiff>, marks: FileMarks[] = []) {
  const guides = new InMemoryGuideRepository();
  const diffs: DiffReader = {
    async read({ worktree }) {
      const diff = worktrees[worktree];
      if (diff === undefined) throw new Error(`no worktree ${worktree}`);
      return diff;
    },
  };
  const patches = { readPatch: () => Promise.reject(new Error("not used")) };
  return { guides, reader: new GuideReader(guides, new GuideDiffs(diffs), patches, new FixedReadMarks(marks)) };
}

it("counts the read lines of the current diff, not those of an older version of a file", async () => {
  const { guides, reader } = openReader({ "/repo": diffOf(newFile("a.ts", 10), newFile("b.ts", 5)) }, [
    { file: "a.ts", version: "1", lines: ["+1", "+2"] },
    { file: "b.ts", version: "0", lines: ["+1"] },
  ]);
  guides.save(createGuide());

  expect(await reader.listLatest(10)).toMatchObject([{ guide: { id: "g1" }, progress: { read: 2, total: 15 } }]);
});

it("lists a guide whose worktree is gone next to the others", async () => {
  const { guides, reader } = openReader({ "/repo": diffOf(newFile("a.ts", 1)) });
  guides.save(createGuide());
  guides.save(createGuide({ id: "g2", worktree: "/gone" }));

  expect(await reader.listLatest(10)).toMatchObject([
    { guide: { id: "g1" }, progress: { read: 0, total: 1 } },
    { guide: { id: "g2" }, progress: { problem: "no worktree /gone" } },
  ]);
});

it("finishes a guide that is read, merged or without its worktree", async () => {
  const marks = [{ file: "a.ts", version: "1", lines: ["+1" as const] }];
  const { guides, reader } = openReader(
    {
      "/read": diffOf(newFile("a.ts", 1)),
      "/unread": diffOf(newFile("a.ts", 1), changedFile("mode.sh")),
      "/merged": { ...diffOf(newFile("a.ts", 9)), isMerged: true },
    },
    marks,
  );
  for (const id of ["read", "unread", "merged", "gone"]) {
    const guide = createGuide({ id, worktree: `/${id}` });
    guide.publish(NOW);
    guides.save(guide);
  }

  const listed = await reader.listInThread("thread");

  expect(listed.filter(({ progress }) => !isFinished(progress)).map(({ guide }) => guide.id)).toEqual(["unread"]);
});
