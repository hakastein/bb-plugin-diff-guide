import { describe, expect, it } from "vitest";
import type { Guide } from "../../src/domain/guide";
import { VersionEdits } from "../../src/domain/version-edits";
import { changedFile, createGuide, newLines, oldLines, wholeFile } from "../builders";

const routeIds = (guide: Guide) => guide.routes.map(({ id }) => id);
const stepNumbers = (guide: Guide, route: string) => guide.route(route).steps.map(({ number }) => number);

function guideWith(...routes: string[]): Guide {
  const guide = createGuide();
  for (const id of routes) guide.addRoute({ id, title: id, kind: "main" });
  return guide;
}

describe("routes", () => {
  it("stay in the given order", () => {
    const guide = guideWith("a", "b");
    guide.addRoute({ id: "c", title: "c", kind: "main", before: "b" });
    guide.updateRoute("b", { before: "a" });
    guide.updateRoute("a", { title: "Renamed" });

    expect(routeIds(guide)).toEqual(["b", "a", "c"]);
  });

  it("change only in the given parts", () => {
    const guide = createGuide();
    guide.addRoute({ id: "r", title: "Route", reason: "Why", kind: "main" });

    guide.updateRoute("r", { title: "Renamed" });
    expect(guide.route("r").toState()).toMatchObject({ title: "Renamed", reason: "Why" });
    guide.updateRoute("r", { reason: "" });
    expect(guide.route("r").toState()).toMatchObject({ title: "Renamed", reason: null });
  });

  it("keep the only mechanical one last", () => {
    const guide = guideWith("a", "b");
    guide.updateRoute("a", { kind: "mechanical" });
    guide.addRoute({ id: "c", title: "c", kind: "main" });

    expect(routeIds(guide)).toEqual(["b", "c", "a"]);
    expect(() => guide.addRoute({ id: "d", title: "d", kind: "mechanical" })).toThrow(
      "route a is already the mechanical one",
    );
    expect(() => guide.updateRoute("b", { kind: "mechanical" })).toThrow("route a is already the mechanical one");
  });

  it("have unique ids fit for a command line", () => {
    const guide = guideWith("a");
    expect(() => guide.addRoute({ id: "a", title: "a", kind: "main" })).toThrow("route a already exists");
    expect(() => guide.addRoute({ id: "a/b", title: "a", kind: "main" })).toThrow("is not lowercase letters");
    expect(() => guide.updateRoute("x", {})).toThrow("has no route x");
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
