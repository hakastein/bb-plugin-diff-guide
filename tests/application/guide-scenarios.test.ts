import { beforeEach, describe, expect, it } from "vitest";
import { GuideDiffs } from "../../src/application/guide-diffs";
import { GuideEditor } from "../../src/application/guide-editor";
import { GuidePublisher } from "../../src/application/guide-publisher";
import type { Guide } from "../../src/domain/guide";
import { diffOf, newFile } from "../builders";
import { FakeClock, FakeDiffReader, InMemoryGuideRepository, SequentialIds } from "./fakes";

const draft = {
  hostId: "host",
  threadId: "thread",
  worktree: "/repo/src",
  base: "main",
  title: "Guide",
  overview: "Overview",
};

let guides: InMemoryGuideRepository;
let reader: FakeDiffReader;
let editor: GuideEditor;
let publisher: GuidePublisher;
let published: string[];

beforeEach(() => {
  guides = new InMemoryGuideRepository();
  reader = new FakeDiffReader(diffOf(newFile("a.ts", 10)));
  const clock = new FakeClock();
  published = [];
  const notifier = { notifyPublished: (guide: Guide) => published.push(guide.id) };
  const diffs = new GuideDiffs(reader);
  editor = new GuideEditor(guides, diffs, clock, new SequentialIds());
  publisher = new GuidePublisher(guides, diffs, clock, notifier);
});

async function createGuideWithRoute(): Promise<string> {
  const { guide } = await editor.create(draft);
  editor.edit(guide.id, (edited) => edited.addRoute({ id: "r", title: "Route", kind: "main" }));
  return guide.id;
}

describe("writing a guide", () => {
  it("starts with the root of the worktree and everything unplaced", async () => {
    const { guide, unplaced } = await editor.create(draft);

    expect(guides.find(guide.id)?.source).toEqual({ hostId: "host", worktree: "/repo", base: "main" });
    expect(unplaced.lines).toBe(10);
  });

  it("reports how much a step adds without reading the diff again", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "One", pieces: ["a.ts:1-6"] });

    expect(await editor.addStep(id, "r", { title: "Two", pieces: ["a.ts:4-8"] })).toEqual({
      route: "r",
      number: 2,
      stepLines: 5,
      routeLines: 8,
      unplacedLines: 2,
    });
    expect(reader.sources).toHaveLength(1);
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

    expect(reader.sources.at(-1)).toEqual({ hostId: "host", worktree: "/repo", base: "develop" });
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

    expect(await publisher.publish(id)).toEqual([{ id: "r", steps: 1, lines: 10 }]);
    expect(guides.find(id)?.toState().publishedAt).not.toBeNull();
    expect(published).toEqual([id]);
  });

  it("compares with the code as it is now", async () => {
    const id = await createGuideWithRoute();
    await editor.addStep(id, "r", { title: "Step", pieces: ["a.ts:1-10"] });
    reader.diff = diffOf(newFile("a.ts", 12));

    expect((await publisher.findUnplaced(id)).lines).toBe(2);
    await expect(publisher.publish(id)).rejects.toThrow("the guide is not ready:\nnot placed: a.ts:11-12");
    expect(guides.find(id)?.toState().publishedAt).toBeNull();
    expect(published).toEqual([]);
  });
});
