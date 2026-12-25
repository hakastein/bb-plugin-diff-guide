import { describe, expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import type { PlacedPiece } from "../../src/domain/piece";
import { ReadLines } from "../../src/domain/read-lines";
import {
  buildReadingPlan,
  createBookmark,
  findNext,
  findPosition,
  groupByFile,
} from "../../src/tab/state/reading-plan";
import { changedFile, createGuide, newFile, newLines, oldLines, wholeFile } from "../builders";

/** A plan of a guide with one route; each argument is the code of a step. */
function planOf(files: ChangedFile[], ...steps: PlacedPiece[][]) {
  const guide = createGuide();
  guide.addRoute({ id: "r", title: "Route", kind: "main" });
  for (const [index, pieces] of steps.entries()) guide.route("r").addStep({ title: `Step ${index + 1}`, pieces });
  return buildReadingPlan({ guide: guide.toState(), files });
}

it("stops at every place of a step in the author's order", () => {
  const pieces = [
    newLines("a.ts", 60, 70),
    newLines("a.ts", 1, 5),
    newLines("a.ts", 8, 12),
    oldLines("a.ts", 13, 14),
    wholeFile("b.ts"),
  ];
  const { places } = planOf([newFile("a.ts", 70), newFile("b.ts", 2)], pieces);

  expect(places.filter(({ route }) => route.id === "r").map(({ stop }) => stop.pieces)).toEqual([
    [pieces[0]],
    [pieces[1], pieces[2]],
    [pieces[3]],
    [pieces[4]],
  ]);
});

it("lists the changed files as the tree shows them: folders first", () => {
  const { files } = planOf([newFile("README.md", 1), newFile("src/b.ts", 1), newFile("src/a/c.ts", 1)]);

  expect(files.map(({ file }) => file.path)).toEqual(["src/a/c.ts", "src/b.ts", "README.md"]);
});

it("ends with the changes no step contains", () => {
  const files = [newFile("src/a.ts", 3), changedFile("logo.png", { binary: true })];
  const { routes } = planOf(files, [newLines("src/a.ts", 1, 2)]);

  expect(routes.map(({ kind }) => kind)).toEqual(["main", "unplaced"]);
  expect(routes[1]?.steps.map(({ title, stops }) => [title, stops[0]?.lines])).toEqual([
    ["a.ts", ["+3"]],
    ["logo.png", []],
  ]);
});

it("leaves out steps and routes whose code is no longer in the diff", () => {
  expect(planOf([newFile("b.ts", 1)], [wholeFile("a.ts")], [wholeFile("b.ts")]).places).toMatchObject([
    { step: { key: "r/2" } },
  ]);
  expect(planOf([], [wholeFile("a.ts")]).routes).toEqual([]);
});

it("groups neighbouring steps in one file and keeps their order", () => {
  const { routes } = planOf(
    [newFile("a.ts", 9), newFile("b.ts", 9)],
    [newLines("a.ts", 1, 2)],
    [newLines("a.ts", 3, 9)],
    [newLines("a.ts", 1, 2), wholeFile("b.ts")],
    [newLines("a.ts", 1, 9)],
  );

  expect(groupByFile(routes[0]?.steps ?? []).map(({ path, steps }) => [path, steps.map(({ key }) => key)])).toEqual([
    ["a.ts", ["r/1", "r/2"]],
    [null, ["r/3"]],
    ["a.ts", ["r/4"]],
  ]);
});

it("finds the reader's place in an updated guide", () => {
  const file = newFile("a.ts", 100);
  const { places } = planOf(
    [file],
    [wholeFile("a.ts")],
    [newLines("a.ts", 1, 2), newLines("a.ts", 50, 60)],
    [newLines("a.ts", 3, 9)],
  );
  const second = createBookmark(places, 2);
  const last = createBookmark(places, 3);
  const updated = planOf([file], [newLines("a.ts", 1, 2)], [newLines("a.ts", 1, 2)]).places;

  expect([second, last].map((bookmark) => findPosition(places, bookmark))).toEqual([2, 3]);
  expect(updated.map(({ step }) => step.key)).toEqual(["r/1", "r/2", "/a.ts"]);
  expect(findPosition(updated, second)).toBe(1);
  expect(findPosition(updated, last)).toBe(2);
  expect(findPosition([], last)).toBe(0);
});

describe("the place after the current one", () => {
  const { places } = planOf(
    [newFile("a.ts", 40)],
    ...[1, 11, 21, 31].map((from) => [newLines("a.ts", from, from + 9)]),
  );
  const readOnly = (...positions: number[]) =>
    ReadLines.fromMarks([]).add(positions.map((position) => places[position]!.stop));

  it.each([
    ["is the next unread one", 0, [1, 2], 3],
    ["is unread even when the current one is read", 1, [0, 1, 2], 3],
    ["is an earlier one when nothing is left below", 3, [1, 2], 0],
    ["does not exist when only the current one is unread", 1, [0, 2, 3], null],
    ["follows in order when the whole guide is read", 1, [0, 1, 2, 3], 2],
    ["does not exist at the end of a guide that is read", 3, [0, 1, 2, 3], null],
  ])("%s", (_, position, read, next) => {
    expect(findNext(places, position, readOnly(...read))).toBe(next);
  });
});

it("sums up what a route does to each file", () => {
  const guide = createGuide();
  const files = [changedFile("a.ts", { added: [{ from: 1, to: 4 }] }), newFile("b.ts", 2)];
  guide.addRoute({ id: "r", title: "Route", kind: "main" });
  guide.route("r").addStep({ title: "One", pieces: [newLines("b.ts", 1, 2), newLines("a.ts", 1, 1)] });
  guide.route("r").addStep({ title: "Two", pieces: [newLines("a.ts", 3, 4)] });
  guide.route("r").describeFile(newLines("a.ts", 3, 3), "Note");
  const [route] = buildReadingPlan({ guide: guide.toState(), files }).routes;

  expect(route?.files).toMatchObject([
    { file: { path: "b.ts" }, lines: ["+1", "+2"], note: null, keyCode: null },
    { file: { path: "a.ts" }, lines: ["+1", "+3", "+4"], note: "Note", keyCode: { lines: { from: 3, to: 3 } } },
  ]);
  expect(route?.files[1]?.firstStop).toBe(route?.steps[0]?.stops[1]);
});
