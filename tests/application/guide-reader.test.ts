import { describe, expect, it } from "vitest";
import { CodeReader } from "../../src/application/code-reader";
import { GuideReader, isFinished, type SeenFile } from "../../src/application/guide-reader";
import type { DiffReader } from "../../src/application/ports";
import type { WorktreeDiff } from "../../src/domain/diff";
import type { FileEdits } from "../../src/domain/line-edits";
import type { ReadMark } from "../../src/domain/read-marks";
import { UNPLACED, type RouteFile } from "../../src/domain/route-files";
import { changedFile, createGuide, diffOf, newFile, newLines, NOW, routeFile, wholeFile } from "../builders";
import { FakeVersionReader, InMemoryGuideRepository, InMemoryReadMarks } from "./fakes";

/** Worktrees by their path; reading any other one fails. */
function openReader(worktrees: Record<string, WorktreeDiff>, edits: Record<string, FileEdits> = {}) {
  const guides = new InMemoryGuideRepository();
  const diffs: DiffReader = {
    async read({ worktree }) {
      const diff = worktrees[worktree];
      if (diff === undefined) throw new Error(`no worktree ${worktree}`);
      return diff;
    },
  };
  const versions = new FakeVersionReader(edits);
  const marks = new InMemoryReadMarks();
  return { guides, marks, reader: new GuideReader(guides, new CodeReader(diffs, versions), versions, marks) };
}

const a = newFile("a.ts", 10);
const start = seen(routeFile("start", a, newLines("a.ts", 1, 4)));
const end = seen(routeFile("end", a, newLines("a.ts", 5, 10)));

function seen({ route, file, lines }: RouteFile): SeenFile {
  return { route, file: file.path, version: file.version, lines };
}

/** Two routes that share `a.ts`: its lines 1-4 and 5-10. */
function sharedFileGuide(draft: Parameters<typeof createGuide>[0] = {}) {
  const guide = createGuide(draft);
  guide.addRoute({ id: "start", title: "Start" });
  guide.route("start").addStep({ title: "Step", pieces: [newLines("a.ts", 1, 4)] });
  guide.addRoute({ id: "end", title: "End" });
  guide.route("end").addStep({ title: "Step", pieces: [newLines("a.ts", 5, 10)] });
  return guide;
}

it("ticks a file in one route of one guide until it is unticked", async () => {
  const { guides, reader } = openReader({ "/repo": diffOf(a) });
  guides.save(sharedFileGuide());
  guides.save(sharedFileGuide({ id: "g2" }));

  reader.setRead("g1", [start], true);
  expect(await reader.listLatest(10)).toMatchObject([
    { guide: { id: "g1" }, progress: { read: 1, total: 2, changedLines: 10, blocks: 0 } },
    { guide: { id: "g2" }, progress: { read: 0, total: 2 } },
  ]);
  expect((await reader.open("g1")).marks).toEqual([{ ...start, isEdited: false }]);

  reader.setRead("g1", [start], false);
  expect((await reader.open("g1")).marks).toEqual([]);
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

it("finishes a guide that is read with its unplaced files, merged, empty or without its worktree", async () => {
  const mode = changedFile("mode.sh");
  const unplaced = seen(routeFile(UNPLACED, mode, wholeFile("mode.sh")));
  const { guides, reader } = openReader({
    "/read": diffOf(a, mode),
    "/unplaced": diffOf(a, mode),
    "/half": diffOf(a),
    "/merged": { ...diffOf(a), isMerged: true },
    "/empty": diffOf(),
  });
  for (const id of ["read", "unplaced", "half", "merged", "empty", "gone"]) {
    const guide = sharedFileGuide({ id, worktree: `/${id}` });
    guide.publish(NOW);
    guides.save(guide);
  }
  reader.setRead("read", [start, end, unplaced], true);
  reader.setRead("unplaced", [start, end], true);
  reader.setRead("half", [end], true);

  const listed = await reader.listInThread("thread");

  expect(listed.filter(({ progress }) => !isFinished(progress)).map(({ guide }) => guide.id)).toEqual([
    "unplaced",
    "half",
  ]);
});

describe("after lines were added to one of two routes", () => {
  const before = [start, end].map((item): ReadMark => ({ ...item, isEdited: false }));
  const now = { ...newFile("a.ts", 12), version: "2" };
  const movedEnd = { ...seen(routeFile("end", now, newLines("a.ts", 7, 12))), isEdited: false };
  const after: ReadMark[] = [{ ...start, version: "2", lines: [], isEdited: true }, movedEnd];
  const edits = { "1..2": { old: [], new: [{ start: 2, count: 0, newStart: 2, newCount: 2 }] } };

  function openEdited() {
    const opened = openReader({ "/repo": diffOf(now) }, edits);
    opened.guides.save(sharedFileGuide());
    return opened;
  }

  function openTicked() {
    const opened = openEdited();
    opened.reader.setRead("g1", [start, end], true);
    return opened;
  }

  it("a guide opens with its steps at their new lines and only that route unread", async () => {
    const { reader, marks, guides } = openTicked();

    const { guide, marks: opened } = await reader.open("g1");

    expect(guide.routes.map(({ steps }) => steps[0]?.pieces[0]?.lines)).toMatchObject([
      { from: 1, to: 6 },
      { from: 7, to: 12 },
    ]);
    expect(opened).toEqual(after);
    expect(marks.list("g1")).toEqual(after);
    expect(guides.find("g1")?.pieces[1]).toEqual(newLines("a.ts", 5, 10));
  });

  it("the author sees which steps were edited and what is read", async () => {
    const { reader, marks } = openTicked();

    expect(await reader.check("g1")).toMatchObject({ edited: [{ route: "start", number: 1 }], marks: after });
    expect(marks.list("g1")).toEqual(before);
  });

  it("the progress counts the moved marks and leaves the saved ones to the open tab", async () => {
    const { reader, marks } = openTicked();

    expect(await reader.listLatest(1)).toMatchObject([{ progress: { read: 1, total: 2, changedLines: 12 } }]);
    expect(marks.list("g1")).toEqual(before);
  });

  it("a tick from the earlier version is refused with everything sent along once the guide was opened again", async () => {
    const { reader, marks } = openTicked();
    await reader.open("g1");
    const other = { route: "end", file: "b.ts", version: "1", lines: [] };

    expect(() => reader.setRead("g1", [other, start], true)).toThrow(expect.objectContaining({ code: "outdated" }));
    expect(marks.list("g1")).toEqual(after);
  });

  it("a tick set while the code is being read is moved too", async () => {
    const { reader } = openEdited();

    const opening = reader.open("g1");
    reader.setRead("g1", [end], true);

    expect((await opening).marks).toEqual([movedEnd]);
  });

  it("the marks of a deleted route are gone", async () => {
    const { guides, reader, marks } = openTicked();
    const guide = sharedFileGuide();
    guide.removeRoute("start");
    guides.save(guide);

    expect((await reader.open("g1")).marks).toEqual([movedEnd]);
    expect(marks.list("g1")).toEqual([movedEnd]);
  });
});

it("shows its author a guide whose worktree is gone", async () => {
  const { guides, reader } = openReader({});
  guides.save(createGuide());

  expect(await reader.check("g1")).toMatchObject({ guide: { title: "Guide" }, problem: "no worktree /repo" });
});
