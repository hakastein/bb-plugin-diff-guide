import { describe, expect, it } from "vitest";
import { CodeReader } from "../../src/application/code-reader";
import { GuideReader, isFinished } from "../../src/application/guide-reader";
import type { DiffReader } from "../../src/application/ports";
import type { WorktreeDiff } from "../../src/domain/diff";
import type { FileEdits } from "../../src/domain/line-edits";
import type { SavedMarks } from "../../src/domain/read-lines";
import { changedFile, createGuide, diffOf, newFile, newLines, NOW } from "../builders";
import { FakeVersionReader, InMemoryGuideRepository, InMemoryReadMarks } from "./fakes";

/** Worktrees by their path; reading any other one fails. */
function openReader(
  worktrees: Record<string, WorktreeDiff>,
  saved: SavedMarks[] = [],
  edits: Record<string, FileEdits> = {},
) {
  const guides = new InMemoryGuideRepository();
  const diffs: DiffReader = {
    async read({ worktree }) {
      const diff = worktrees[worktree];
      if (diff === undefined) throw new Error(`no worktree ${worktree}`);
      return diff;
    },
  };
  const versions = new FakeVersionReader(edits);
  const marks = new InMemoryReadMarks(saved);
  return { guides, marks, reader: new GuideReader(guides, new CodeReader(diffs, versions), versions, marks) };
}

it("counts the read lines of the current diff, not those of an unknown version of a file", async () => {
  const { guides, reader } = openReader({ "/repo": diffOf(newFile("a.ts", 10), newFile("b.ts", 5)) }, [
    { file: "a.ts", version: "1", lines: ["+1", "+2"], edited: [] },
    { file: "b.ts", version: "0", lines: ["+1"], edited: [] },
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
  const marks = [{ file: "a.ts", version: "1", lines: ["+1" as const], edited: [] }];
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

describe("after an edit at the start of a file", () => {
  const before = { file: "a.ts", version: "1", lines: ["+1" as const, "+9" as const], edited: [] };
  const after = { file: "a.ts", version: "2", lines: ["+1" as const, "+11" as const], edited: ["+2", "+3"] };
  const edits = { "1..2": { old: [], new: [{ start: 2, count: 0, newStart: 2, newCount: 2 }] } };

  function openEdited() {
    const opened = openReader({ "/repo": diffOf({ ...newFile("a.ts", 12), version: "2" }) }, [before], edits);
    const guide = createGuide();
    guide.addRoute({ id: "r", title: "Route", kind: "main" });
    guide.route("r").addStep({ title: "Start", pieces: [newLines("a.ts", 1, 4)] });
    guide.route("r").addStep({ title: "End", pieces: [newLines("a.ts", 5, 10)] });
    opened.guides.save(guide);
    return opened;
  }

  it("a guide opens with steps and marks at their new lines", async () => {
    const { reader, marks, guides } = openEdited();

    const { guide, read } = await reader.open("g1");

    expect(guide.routes[0]?.steps.map(({ pieces }) => pieces[0]?.lines)).toMatchObject([
      { from: 1, to: 6 },
      { from: 7, to: 12 },
    ]);
    expect(read).toEqual([after]);
    expect(marks.list()).toEqual([after]);
    expect(guides.find("g1")?.pieces[1]).toEqual(newLines("a.ts", 5, 10));
  });

  it("the author sees which steps were edited", async () => {
    expect(await openEdited().reader.check("g1")).toMatchObject({ edited: [{ route: "r", number: 1 }] });
  });

  it("the progress counts the moved marks and leaves the saved ones to the open tab", async () => {
    const { reader, marks } = openEdited();

    expect(await reader.listLatest(1)).toMatchObject([{ progress: { read: 2, total: 12 } }]);
    expect(marks.list()).toEqual([before]);
    reader.mark("g1", [{ file: "a.ts", version: "1", lines: ["+2"] }], true);
    expect(marks.list()[0]?.lines).toEqual(["+1", "+9", "+2"]);
  });

  it("marks of the earlier version are refused once the guide was opened again", async () => {
    const { reader, marks } = openEdited();
    await reader.open("g1");

    expect(() => reader.mark("g1", [{ file: "a.ts", version: "1", lines: ["+2"] }], true)).toThrow("another version");
    expect(marks.list()).toEqual([after]);
  });
});

it("shows its author a guide whose worktree is gone", async () => {
  const { guides, reader } = openReader({});
  guides.save(createGuide());

  expect(await reader.check("g1")).toMatchObject({ guide: { title: "Guide" }, problem: "no worktree /repo" });
});
