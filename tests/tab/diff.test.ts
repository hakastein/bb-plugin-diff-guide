import { expect, it } from "vitest";
import type { ChangedLine } from "../../src/domain/piece";
import { listBlockLines } from "../../src/tab/diff/changed-block";
import { changedFile } from "../builders";

const file = changedFile("a.ts", {
  added: [
    { from: 3, to: 3 },
    { from: 20, to: 21 },
  ],
  removed: [
    { from: 3, to: 4, after: 2 },
    { from: 9, to: 9, after: 7 },
  ],
});

it.each<[ChangedLine, ChangedLine[]]>([
  ["+3", ["+3", "-3", "-4"]],
  ["-4", ["+3", "-3", "-4"]],
  ["-9", ["-9"]],
  ["+21", ["+20", "+21"]],
])("finds the changed block around %s", (line, block) => {
  expect(listBlockLines(file, line)).toEqual(block);
});
