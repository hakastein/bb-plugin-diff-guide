import { describe, expect, it } from "vitest";
import type { Guide } from "../../src/domain/guide";
import type { GuideErrorCode } from "../../src/domain/guide-error";
import { VersionEdits } from "../../src/domain/version-edits";
import { changedFile, createGuide, newLines, oldLines, wholeFile } from "../builders";

const routeIds = (guide: Guide) => guide.routes.map(({ id }) => id);
const stepNumbers = (guide: Guide, route: string) => guide.route(route).steps.map(({ number }) => number);

function guideWith(...routes: string[]): Guide {
  const guide = createGuide();
  for (const id of routes) guide.addRoute({ id, title: id });
  return guide;
}

describe("routes", () => {
  it("stay in the given order", () => {
    const guide = guideWith("a", "b");
    guide.addRoute({ id: "c", title: "c", before: "b" });
    guide.updateRoute("b", { before: "a" });
    guide.updateRoute("a", { title: "Renamed" });

    expect(routeIds(guide)).toEqual(["b", "a", "c"]);
  });

  it("change only in the given parts", () => {
    const guide = createGuide();
    guide.addRoute({ id: "r", title: "Route", reason: "Why" });

    guide.updateRoute("r", { title: "Renamed" });
    expect(guide.route("r").toState()).toMatchObject({ title: "Renamed", reason: "Why" });
    guide.updateRoute("r", { reason: "" });
    expect(guide.route("r").toState()).toMatchObject({ title: "Renamed", reason: null });
  });

  it("have unique ids fit for a command line", () => {
    const guide = guideWith("a");
    expect(() => guide.addRoute({ id: "a", title: "a" })).toThrow("route a already exists");
    expect(() => guide.addRoute({ id: "a/b", title: "a" })).toThrow("is not lowercase letters");
    expect(() => guide.updateRoute("x", {})).toThrow("has no route x");
  });
});

describe("blocks", () => {
  const broken = (code: GuideErrorCode) => expect.objectContaining({ code });

  function twoLevelGuide(): Guide {
    const guide = createGuide();
    for (const id of ["x", "y"]) guide.addBlock({ id, title: id, summary: `About ${id}` });
    for (const [id, block] of Object.entries({ a: "x", b: "y", c: "x" })) guide.addRoute({ id, title: id, block });
    return guide;
  }

  it("stay in the given order and change only in the given parts", () => {
    const guide = twoLevelGuide();
    guide.addBlock({ id: "z", title: "z", before: "y" });
    guide.updateBlock("y", { before: "x" });
    guide.updateBlock("x", { title: "Renamed" });

    expect(guide.toState().blocks).toEqual([
      { id: "y", title: "y", summary: "About y", nodes: [], edges: [] },
      { id: "x", title: "Renamed", summary: "About x", nodes: [], edges: [] },
      { id: "z", title: "z", summary: null, nodes: [], edges: [] },
    ]);
  });

  it("have unique ids fit for a command line and a short summary", () => {
    const guide = twoLevelGuide();

    expect(() => guide.addBlock({ id: "x", title: "x" })).toThrow(broken("already_exists"));
    expect(() => guide.addBlock({ id: "x/1", title: "x" })).toThrow(broken("invalid_id"));
    expect(() => guide.addBlock({ id: "z", title: "z", before: "none" })).toThrow(broken("not_found"));
    expect(() => guide.updateBlock("none", {})).toThrow(broken("not_found"));
    expect(() => guide.removeBlock("none")).toThrow(broken("not_found"));
    expect(() => guide.diagramOf("none")).toThrow(broken("not_found"));
    expect(() => guide.updateBlock("x", { summary: "a\nb" })).toThrow(broken("invalid_text"));
    expect(() => guide.updateBlock("x", { summary: "x".repeat(401) })).toThrow(broken("invalid_text"));
  });

  it("take a route without moving it among the others", () => {
    const guide = twoLevelGuide();
    guide.addRoute({ id: "d", title: "d", block: "x", before: "c" });
    guide.updateRoute("a", { block: "y" });
    guide.updateRoute("a", { title: "Renamed" });

    expect(guide.routes.map((route) => [route.id, route.toState().block])).toEqual([
      ["a", "y"],
      ["b", "y"],
      ["d", "x"],
      ["c", "x"],
    ]);
    guide.updateRoute("c", { block: "y", before: "b" });
    expect(routeIds(guide)).toEqual(["a", "c", "b", "d"]);
  });

  it("order only their own routes", () => {
    const guide = twoLevelGuide();

    expect(() => guide.addRoute({ id: "d", title: "d", block: "x", before: "b" })).toThrow(broken("invalid_order"));
    expect(() => guide.updateRoute("a", { before: "b" })).toThrow(broken("invalid_order"));
    expect(() => guide.updateRoute("a", { block: "y", before: "c" })).toThrow(broken("invalid_order"));
    expect(() => guide.addRoute({ id: "d", title: "d", block: "none" })).toThrow(broken("not_found"));
    expect(() => guide.updateRoute("a", { block: "none" })).toThrow(broken("not_found"));
  });

  it("have diagrams apart from the one of the guide", () => {
    const guide = twoLevelGuide();
    guide.diagramOf().addNode("x", "Block");
    guide.diagramOf("x").addNode("a", "Route");

    expect(guide.toState()).toMatchObject({
      nodes: [{ id: "x", title: "Block" }],
      blocks: [{ nodes: [{ id: "a", title: "Route" }] }, { nodes: [] }],
    });
  });

  it("leave a flat guide as it was before them when they are deleted", () => {
    const guide = guideWith("a", "b");
    guide.route("a").addStep({ title: "Step", pieces: [wholeFile("a.ts")] });
    const flat = guide.toState();
    guide.addBlock({ id: "x", title: "x", summary: "About x" });
    guide.updateRoute("a", { block: "x" });
    guide.diagramOf("x").addNode("a", "Route");
    expect(guide.route("a").toState().block).toBe("x");

    guide.removeBlock("x");
    expect(guide.toState()).toEqual(flat);
  });
});

describe("steps", () => {
  it("keep their numbers when they move", () => {
    const guide = guideWith("r");
    const route = guide.route("r");
    for (const title of ["one", "two", "three"]) route.addStep({ title, pieces: [] });
    route.updateStep(3, { before: 1 });
    route.removeStep(2);
    route.addStep({ title: "four", pieces: [], before: 1 });

    expect(stepNumbers(guide, "r")).toEqual([3, 4, 1]);
    expect(() => route.updateStep(1, { before: 2 })).toThrow("has no step r/2");
  });

  it("change only in the given parts", () => {
    const route = guideWith("r").route("r");
    route.addStep({ title: "Step", note: "Note", pieces: [wholeFile("a.ts")] });

    expect(route.updateStep(1, { title: "Renamed" })).toEqual({
      number: 1,
      title: "Renamed",
      note: "Note",
      pieces: [wholeFile("a.ts")],
    });
    expect(route.updateStep(1, { note: "" })).toMatchObject({ title: "Renamed", note: null });
  });
});

describe("steps after an edit", () => {
  it("move with their code and tell where it was edited", () => {
    const guide = guideWith("r");
    const route = guide.route("r");
    route.addStep({ title: "below", pieces: [newLines("a.ts", 10, 20), oldLines("a.ts", 5, 6)] });
    route.addStep({ title: "edited", pieces: [newLines("a.ts", 1, 4)] });
    route.addStep({ title: "removed", pieces: [newLines("a.ts", 30, 31)] });
    route.addStep({ title: "whole", pieces: [wholeFile("a.ts")] });
    route.addStep({ title: "same", pieces: [newLines("b.ts", 1, 2)] });
    route.addStep({ title: "lost", pieces: [newLines("c.ts", 1, 2)] });
    const edits = new VersionEdits([
      [
        { from: "1", to: "2" },
        {
          old: [],
          new: [
            { start: 2, count: 1, newStart: 2, newCount: 4 },
            { start: 30, count: 2, newStart: 33, newCount: 0 },
          ],
        },
      ],
    ]);

    const files = [changedFile("a.ts", { version: "2" }), changedFile("b.ts"), changedFile("c.ts", { version: "9" })];
    const edited = guide.follow(files, edits);

    expect(edited.map(({ number }) => number)).toEqual([2, 3, 4, 6]);
    const now = { version: "2" };
    expect(route.steps.map(({ pieces }) => pieces)).toEqual([
      [
        { ...newLines("a.ts", 13, 23), ...now },
        { ...oldLines("a.ts", 5, 6), ...now },
      ],
      [{ ...newLines("a.ts", 1, 7), ...now }],
      [],
      [{ ...wholeFile("a.ts"), ...now }],
      [newLines("b.ts", 1, 2)],
      [newLines("c.ts", 1, 2)],
    ]);
    expect(guide.follow(files, edits).map(({ number }) => number)).toEqual([6]);
  });
});

describe("texts", () => {
  it.each([
    ["an empty title", { title: "  " }, "the title is empty"],
    ["a long title", { title: "x".repeat(81) }, "the title is 81 characters long, the limit is 80"],
    ["a title of two lines", { title: "a\nb" }, "the title must be a single line"],
    ["a long overview", { overview: "x".repeat(1501) }, "the limit is 1500"],
  ])("reject %s", (_, texts, message) => {
    expect(() => createGuide(texts)).toThrow(message);
  });

  it("allow an overview of several lines", () => {
    expect(createGuide({ overview: "One.\n\nTwo.\n" }).overview).toBe("One.\n\nTwo.");
  });
});

describe("diagram", () => {
  it("connects existing nodes and drops the edges of a removed one", () => {
    const { diagram } = createGuide();
    for (const id of ["api", "db", "log"]) diagram.addNode(id, id);
    diagram.connect("api", "db", "writes");
    diagram.connect("api", "log");
    diagram.removeNode("log");

    expect(diagram.toState().edges).toEqual([{ from: "api", to: "db", title: "writes" }]);
    expect(() => diagram.connect("api", "log")).toThrow("there is no node log");
    expect(() => diagram.connect("api", "db")).toThrow("already exists");
    expect(() => diagram.addNode("api", "API")).toThrow("already exists");
    expect(() => diagram.disconnect("db", "api")).toThrow("there is no edge db api");
  });
});
