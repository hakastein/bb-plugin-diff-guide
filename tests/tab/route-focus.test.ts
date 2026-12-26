import { expect, it } from "vitest";
import { findFocus } from "../../src/tab/diff/route-focus";
import { changedFile, newLines, routeFile, wholeFile } from "../builders";

const file = changedFile("a.ts", { added: [{ from: 1, to: 4 }], removed: [{ from: 8, to: 8, after: 60 }] });

it("keeps the lines of the route bright next to the edits of other routes", () => {
  expect(findFocus(routeFile("r", file, newLines("a.ts", 1, 2)))).toEqual(new Set(["+1", "+2"]));
  expect(findFocus(routeFile("r", file, newLines("a.ts", 1, 4)))).toEqual(new Set(["+1", "+2", "+3", "+4"]));
});

it("dims nothing in a file that belongs to one route", () => {
  expect(findFocus(routeFile("r", file, wholeFile("a.ts")))).toBeNull();
  const logo = changedFile("logo.png", { binary: true });
  expect(findFocus(routeFile("r", logo, wholeFile("logo.png")))).toBeNull();
});
