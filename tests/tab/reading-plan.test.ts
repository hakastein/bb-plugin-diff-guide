import { expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import type { Piece } from "../../src/domain/piece";
import { buildReadingPlan, groupByFile } from "../../src/tab/state/reading-plan";
import { changedFile, createGuide, newFile, newLines, oldLines, wholeFile } from "../builders";

/** A plan of a guide with one route; each argument is the code of a step. */
function planOf(files: ChangedFile[], ...steps: Piece[][]) {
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
