import { expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import type { PlacedPiece } from "../../src/domain/piece";
import { describeOrigin } from "../../src/tab/labels";
import { buildReadingPlan } from "../../src/tab/state/reading-plan";
import { changedFile, createGuide, newFile, newLines, oldLines, wholeFile } from "../builders";

/** A plan of a guide with one route; each argument is the code of a step. */
function planOf(files: ChangedFile[], ...steps: PlacedPiece[][]) {
  const guide = createGuide();
  guide.addRoute({ id: "r", title: "Route", kind: "main" });
  for (const [index, pieces] of steps.entries()) guide.route("r").addStep({ title: `Step ${index + 1}`, pieces });
  return buildReadingPlan({ guide: guide.toState(), files });
}

it("lists the changed files as the tree shows them: folders first", () => {
  const { files } = planOf([newFile("README.md", 1), newFile("src/b.ts", 1), newFile("src/a/c.ts", 1)]);

  expect(files.map(({ file }) => file.path)).toEqual(["src/a/c.ts", "src/b.ts", "README.md"]);
});

it("ends with the changes no step contains", () => {
  const files = [newFile("src/a.ts", 3), changedFile("logo.png", { binary: true })];
  const { routes } = planOf(files, [newLines("src/a.ts", 1, 2)]);

  expect(routes.map(({ kind }) => kind)).toEqual(["main", "unplaced"]);
  expect(routes[1]?.files.map(({ file, lines }) => [file.path, lines])).toEqual([
    ["src/a.ts", ["+3"]],
    ["logo.png", []],
  ]);
});

it("leaves out files and routes whose code is no longer in the diff", () => {
  const { routes } = planOf([newFile("b.ts", 1)], [wholeFile("a.ts")], [wholeFile("b.ts")]);

  expect(routes.map(({ files }) => files.map(({ file }) => file.path))).toEqual([["b.ts"]]);
  expect(planOf([], [wholeFile("a.ts")]).routes).toEqual([]);
});

it("lists a file of a route once, with the lines of all its steps", () => {
  const files = [changedFile("a.ts", { added: [{ from: 1, to: 4 }] }), newFile("b.ts", 2)];
  const { routes } = planOf(
    files,
    [newLines("b.ts", 1, 2), newLines("a.ts", 1, 1)],
    [newLines("a.ts", 3, 4), newLines("a.ts", 1, 1)],
  );

  expect(routes[0]?.files.map(({ file, lines }) => [file.path, lines])).toEqual([
    ["b.ts", ["+1", "+2"]],
    ["a.ts", ["+1", "+3", "+4"]],
  ]);
});

it("shows what is said about a file, without key code that does not fit it", () => {
  const files = [newFile("a.ts", 4), newFile("b.ts", 2)];
  const guide = createGuide();
  guide.addRoute({ id: "r", title: "Route", kind: "main" });
  guide.route("r").addStep({ title: "Step", pieces: files.map(({ path }) => wholeFile(path)) });
  guide.route("r").describeFile(newLines("a.ts", 3, 3), "Fits");
  guide.route("r").describeFile(oldLines("b.ts", 9, 9), "Does not fit");
  const { routes } = buildReadingPlan({ guide: guide.toState(), files });

  expect(routes[0]?.files).toMatchObject([
    { note: "Fits", keyCode: { lines: { from: 3, to: 3 } } },
    { note: "Does not fit", keyCode: null },
  ]);
});

it("names both ends of a moved file", () => {
  const old = changedFile("src/old.ts", { kind: "deleted", newLines: 0, removed: [{ from: 1, to: 2, after: 0 }] });
  const files = [old, newFile("src/new.ts", 2)];
  const guide = createGuide();
  guide.addRoute({ id: "r", title: "Route", kind: "main" });
  guide.route("r").addStep({ title: "Step", pieces: files.map(({ path }) => wholeFile(path)) });
  guide.route("r").describeFile(wholeFile("src/old.ts"), "Moved", "src/new.ts");
  const [route] = buildReadingPlan({ guide: guide.toState(), files }).routes;

  expect(route?.files.map(describeOrigin)).toEqual(["перемещён в new.ts", "перемещён из old.ts"]);
});
