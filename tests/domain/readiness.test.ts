import { describe, expect, it } from "vitest";
import type { Guide } from "../../src/domain/guide";
import { findProblems } from "../../src/domain/readiness";
import { changedFile, createGuide, diffOf, newFile, newLines, wholeFile } from "../builders";

const diff = diffOf(newFile("a.ts", 401), newFile("lock.json", 900));

it("accepts a guide that places everything", () => {
  const guide = createGuide({ overview: "Overview" });
  guide.addRoute({ id: "one", title: "One", reason: "Why" });
  guide.addRoute({ id: "two", title: "Two", reason: "Why" });
  guide.route("one").addStep({ title: "Step", pieces: [newLines("a.ts", 1, 400)] });
  guide.route("two").addStep({ title: "Step", pieces: [newLines("a.ts", 390, 401), wholeFile("lock.json")] });
  guide.route("one").describeFile(newLines("a.ts", 1, 12), "Note");
  guide.route("two").describeFile(wholeFile("a.ts"), "Note");
  guide.route("two").describeFile(wholeFile("lock.json"), "Note");
  guide.diagram.addNode("queue", "A part no route covers");

  expect(findProblems(guide, diff)).toEqual([]);
});

describe("a guide with blocks", () => {
  const files = diffOf(newFile("a.ts", 3));

  function readyGuide(): Guide {
    const guide = createGuide({ overview: "Overview" });
    for (const [index, id] of ["first", "second"].entries()) {
      guide.addBlock({ id: `${id}-block`, title: id, summary: "Summary" });
      addReadyRoute(guide, `${id}-route`, index + 1, `${id}-block`);
      guide.diagram.addNode(`${id}-block`, id);
      guide.diagramOf(`${id}-block`).addNode(`${id}-route`, id);
    }
    addReadyRoute(guide, "third-route", 3, "second-block");
    return guide;
  }

  function addReadyRoute(guide: Guide, id: string, line: number, block?: string): void {
    guide.addRoute({ id, title: id, reason: "Why", block });
    guide.route(id).addStep({ title: "Step", pieces: [newLines("a.ts", line, line)] });
    guide.route(id).describeFile(wholeFile("a.ts"), "Note");
  }

  it.each<[string, (guide: Guide) => void, string]>([
    ["a block without a summary", (guide) => guide.updateBlock("first-block", { summary: "" }), "first-block"],
    ["a block without routes", (guide) => guide.addBlock({ id: "empty", title: "Empty", summary: "S" }), "empty"],
    ["a route in no block", (guide) => addReadyRoute(guide, "loose", 1), "loose"],
    ["a node that is not a block", (guide) => guide.diagram.addNode("third-route", "Route"), "third-route"],
    [
      "a node of a block that is a route of another one",
      (guide) => guide.diagramOf("first-block").addNode("third-route", "Route"),
      "third-route",
    ],
  ])("is not ready with %s", (_, spoil, name) => {
    const guide = readyGuide();
    spoil(guide);

    expect(findProblems(guide, files)).toEqual([expect.stringContaining(name)]);
  });
});

it("names everything that is missing at once", () => {
  const guide = createGuide();
  guide.addRoute({ id: "empty", title: "Empty" });
  guide.addRoute({ id: "r", title: "Route", reason: "Why" });
  guide.route("r").addStep({ title: "Removed", pieces: [] });
  guide
    .route("r")
    .addStep({ title: "Step", pieces: [wholeFile("a.ts"), newLines("a.ts", 400, 500), wholeFile("gone.ts")] });

  expect(findProblems(guide, diff)).toEqual([
    "the overview is empty",
    "route empty has no reason",
    "route empty has no steps",
    "step r/1: its code is gone",
    "step r/2: a.ts: 400-500 ends after the last line, 401, of the new side",
    "step r/2: gone.ts is not changed in this diff",
    "route r does not describe a.ts",
    "not placed: lock.json:1-900",
  ]);
});

it("checks what is said about the files of a route", () => {
  const guide = createGuide({ overview: "Overview" });
  const files = diffOf(
    changedFile("a.ts", { added: [{ from: 10, to: 20 }], removed: [{ from: 10, to: 12, after: 9 }] }),
    changedFile("b.ts", { added: [{ from: 1, to: 1 }] }),
  );
  guide.addRoute({ id: "r", title: "Route", reason: "Why" });
  guide.route("r").addStep({ title: "Step", pieces: [wholeFile("a.ts"), wholeFile("b.ts")] });
  guide.route("r").describeFile(newLines("a.ts", 10, 19), "Note");
  guide.route("r").describeFile(newLines("b.ts", 50, 50), "Note");
  guide.route("r").describeFile(wholeFile("gone.ts"), "Note");

  expect(findProblems(guide, files)).toEqual([
    "route r describes gone.ts, which none of its steps shows",
    "route r: the key code b.ts:50 has no changed lines",
    "route r shows 14 lines of key code, the limit is 12",
  ]);
});
