import { beforeEach, describe, expect, it } from "vitest";
import { CodeReader } from "../../src/application/code-reader";
import { GuideEditor } from "../../src/application/guide-editor";
import { GuidePublisher } from "../../src/application/guide-publisher";
import type { Guide } from "../../src/domain/guide";
import { changedFile, diffOf, newFile } from "../builders";
import {
  FakeClock,
  FakeDiffReader,
  FakeVersionReader,
  InMemoryGuideRepository,
  InMemoryReadMarks,
  SequentialIds,
} from "./fakes";

const draft = {
  hostId: "host",
  threadId: "thread",
  worktree: "/repo/src",
  base: "main",
  title: "Guide",
  overview: "Overview",
};

let guides: InMemoryGuideRepository;
let marks: InMemoryReadMarks;
let reader: FakeDiffReader;
let editor: GuideEditor;
let publisher: GuidePublisher;
let published: string[];

beforeEach(() => {
  guides = new InMemoryGuideRepository();
  marks = new InMemoryReadMarks();
  reader = new FakeDiffReader(diffOf(newFile("a.ts", 10)));
  const clock = new FakeClock();
  published = [];
  const notifier = { notifyPublished: (guide: Guide) => published.push(guide.id) };
  const versions = new FakeVersionReader({
    "1..2": { old: [], new: [{ start: 1, count: 0, newStart: 1, newCount: 2 }] },
  });
  const code = new CodeReader(reader, versions);
  editor = new GuideEditor(guides, code, clock, new SequentialIds());
  publisher = new GuidePublisher(guides, code, marks, clock, notifier);
});

async function createGuideWithRoute(): Promise<string> {
  const { guide } = await editor.create(draft);
  editor.edit(guide.id, (edited) => edited.addRoute({ id: "r", title: "Route", reason: "Why" }));
  return guide.id;
}

describe("writing a guide", () => {
  it("starts with the root of the worktree and everything unplaced", async () => {
    const { guide, unplaced } = await editor.create(draft);

    expect(guides.find(guide.id)?.source).toEqual({ hostId: "host", worktree: "/repo", base: "main", moves: [] });
    expect(unplaced.lines).toBe(10);
  });

  it("reports how much a step adds", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "One", pieces: ["a.ts:1-6"] });

    expect(await editor.addStep(id, "r", { title: "Two", pieces: ["a.ts:4-8"] })).toEqual({
      route: "r",
      number: 2,
      stepLines: 5,
      routeLines: 8,
      unplacedLines: 2,
    });
  });

  it("counts earlier steps where their code is now", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "One", pieces: ["a.ts:1-6"] });
    reader.diff = diffOf({ ...newFile("a.ts", 12), version: "2" });

    expect(await editor.addStep(id, "r", { title: "Two", pieces: ["a.ts:1-2"] })).toMatchObject({
      stepLines: 2,
      routeLines: 8,
      unplacedLines: 4,
    });
  });

  it("keeps every step when they are added at the same time", async () => {
    const id = await createGuideWithRoute();
    await Promise.all(
      [1, 2, 3].map((line) => editor.addStep(id, "r", { title: `Line ${line}`, pieces: [`a.ts:${line}`] })),
    );

    expect(
      guides
        .find(id)
        ?.route("r")
        .steps.map(({ title }) => title),
    ).toEqual(["Line 1", "Line 2", "Line 3"]);
  });

  it("moves only a deleted file into a new one, once", async () => {
    const id = await createGuideWithRoute();
    const old = changedFile("old.ts", { kind: "deleted", newLines: 0, removed: [{ from: 1, to: 2, after: 0 }] });
    reader.diff = diffOf(newFile("a.ts", 10), old, changedFile("b.ts"));

    await editor.addMove(id, { from: "old.ts", to: "a.ts" });
    expect(guides.find(id)?.source.moves).toEqual([{ from: "old.ts", to: "a.ts" }]);
    await expect(editor.addMove(id, { from: "old.ts", to: "a.ts" })).rejects.toThrow("already moved");
    await expect(editor.addMove(id, { from: "a.ts", to: "old.ts" })).rejects.toThrow("a.ts is not a deleted file");
    await expect(editor.addMove(id, { from: "old.ts", to: "b.ts" })).rejects.toThrow("b.ts is not a new file");
  });

  it("keeps the last thing said about a file", async () => {
    const id = await createGuideWithRoute();
    await editor.describeFile(id, "r", "a.ts:4-5", "First");
    expect(await editor.describeFile(id, "r", "a.ts", "Second")).toBe("a.ts");

    expect(guides.find(id)?.route("r").files).toEqual([{ path: "a.ts", note: "Second", keyCode: null }]);
    await expect(editor.describeFile(id, "r", "a.ts:1,3", "Third")).rejects.toThrow("more than one range");
    editor.edit(id, (guide) => guide.route("r").removeFile("a.ts"));
    expect(guides.find(id)?.route("r").files).toEqual([]);
  });

  it("leaves the guide as it was when a change is wrong", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "Step", pieces: ["a.ts:1"] });
    const before = guides.find(id)?.toState();

    await expect(
      editor.updateStep(id, { route: "r", number: 1 }, { title: "New", pieces: ["a.ts:11"] }),
    ).rejects.toThrow("a.ts: 11");
    expect(() =>
      editor.edit(id, (guide) => {
        guide.update({ title: "New" });
        guide.removeRoute("x");
      }),
    ).toThrow("has no route x");
    expect(guides.find(id)?.toState()).toEqual(before);
  });

  it("checks pieces against the diff with the new base", async () => {
    const id = await createGuideWithRoute();
    reader.diff = diffOf(newFile("b.ts", 1));
    await editor.changeBase(id, "develop");
    await editor.addStep(id, "r", { title: "Step", pieces: ["b.ts"] });

    expect(reader.sources.at(-1)).toEqual({ hostId: "host", worktree: "/repo", base: "develop", moves: [] });
    expect(guides.find(id)?.source.base).toBe("develop");
  });

  it("names a guide that does not exist", async () => {
    expect(() => editor.delete("x")).toThrow("there is no guide x");
    await expect(publisher.publish("x")).rejects.toThrow("there is no guide x");
  });
});

describe("publishing a guide", () => {
  it("prints the size of each route and tells the tabs", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "Step", pieces: ["a.ts"] });
    await editor.describeFile(id, "r", "a.ts", "Note");

    expect(await publisher.publish(id)).toEqual({
      routes: [{ id: "r", steps: 1, lines: 10, read: 0, total: 1 }],
      blocks: [],
    });
    expect(guides.find(id)?.toState().publishedAt).not.toBeNull();
    expect(published).toEqual([id]);
  });

  it("prints the size of each block, counting a line of two routes once", async () => {
    const { guide } = await editor.create(draft);
    editor.edit(guide.id, (edited) => {
      for (const id of ["x", "y"]) edited.addBlock({ id, title: id, summary: "Summary" });
    });
    for (const [id, block, piece] of [
      ["one", "x", "a.ts:1-6"],
      ["two", "x", "a.ts:4-8"],
      ["three", "y", "a.ts:9-10"],
    ] as const) {
      editor.edit(guide.id, (edited) => edited.addRoute({ id, title: id, reason: "Why", block }));
      await editor.addStep(guide.id, id, { title: "Step", pieces: [piece] });
      await editor.describeFile(guide.id, id, "a.ts", "Note");
    }
    const lines = ["+4", "+5", "+6", "+7", "+8"] as const;
    marks.save(guide.id, [{ route: "two", file: "a.ts", version: "1", lines: [...lines], isEdited: false }]);

    expect(await publisher.publish(guide.id)).toEqual({
      routes: [
        { id: "one", steps: 1, lines: 6, read: 0, total: 1 },
        { id: "two", steps: 1, lines: 5, read: 1, total: 1 },
        { id: "three", steps: 1, lines: 2, read: 0, total: 1 },
      ],
      blocks: [
        { id: "x", routes: 2, lines: 8, read: 1, total: 2 },
        { id: "y", routes: 1, lines: 2, read: 0, total: 1 },
      ],
    });
  });

  it("compares with the code as it is now", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "Step", pieces: ["a.ts:1-10"] });
    await editor.describeFile(id, "r", "a.ts:4-5", "Note");
    reader.diff = diffOf({ ...newFile("a.ts", 12), version: "2" });

    expect((await publisher.findUnplaced(id)).lines).toBe(2);
    await expect(publisher.publish(id)).rejects.toThrow("the guide is not ready:\nnot placed: a.ts:1-2");
    expect(guides.find(id)?.toState().publishedAt).toBeNull();
    expect(published).toEqual([]);

    await editor.addStep(id, "r", { title: "Start", pieces: ["a.ts:1-2"] });
    await publisher.publish(id);
    expect(guides.find(id)?.pieces).toMatchObject([
      { version: "2", lines: { from: 3, to: 12 } },
      { version: "2", lines: { from: 1, to: 2 } },
    ]);
    expect(guides.find(id)?.route("r").files).toMatchObject([
      { path: "a.ts", note: "Note", keyCode: { version: "2", lines: { from: 6, to: 7 } } },
    ]);
  });
});
