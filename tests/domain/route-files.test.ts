import { expect, it } from "vitest";
import { countDelta, listRouteFiles, UNPLACED } from "../../src/domain/route-files";
import { changedFile, createGuide, newFile, newLines, oldLines, routeFile, wholeFile } from "../builders";

const a = changedFile("a.ts", { added: [{ from: 1, to: 6 }], removed: [{ from: 3, to: 4, after: 50 }] });
const logo = changedFile("logo.png", { binary: true });

it("lists what every route owns in its files, the unplaced changes last", () => {
  const guide = createGuide();
  for (const id of ["one", "two"]) guide.addRoute({ id, title: id });
  guide.route("one").addStep({ title: "Step", pieces: [wholeFile("b.ts"), wholeFile("gone.ts")] });
  guide.route("one").addStep({ title: "Step", pieces: [newLines("a.ts", 1, 2)] });
  guide.route("two").addStep({ title: "Step", pieces: [newLines("a.ts", 2, 4), oldLines("a.ts", 3, 4)] });
  const files = [a, newFile("b.ts", 1), logo];

  expect(listRouteFiles(guide, files).map(({ route, file, lines }) => [route, file.path, lines])).toEqual([
    ["one", "b.ts", ["+1"]],
    ["one", "a.ts", ["+1", "+2"]],
    ["two", "a.ts", ["+2", "+3", "+4", "-3", "-4"]],
    [UNPLACED, "a.ts", ["+5", "+6"]],
    [UNPLACED, "logo.png", []],
  ]);
});

it("counts a line that several routes own once", () => {
  const items = [
    routeFile("one", a, newLines("a.ts", 1, 4)),
    routeFile("two", a, wholeFile("a.ts")),
    routeFile("two", newFile("b.ts", 2), wholeFile("b.ts")),
    routeFile("two", logo, wholeFile("logo.png")),
  ];

  expect(countDelta(items)).toEqual({ added: 8, removed: 2 });
});
