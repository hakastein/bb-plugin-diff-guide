import { expect, it } from "vitest";
import { cutPiece } from "../../src/tab/diff/cut-piece";
import { changedFile } from "../builders";

const number = (prefix: string, count: number) => Array.from({ length: count }, (_, i) => `${prefix} ${i + 1}\n`);

const file = changedFile("src/a.ts", {
  oldLines: 10,
  newLines: 9,
  added: [{ from: 3, to: 3 }],
  removed: [{ from: 3, to: 4, after: 2 }],
});
const text = { additionLines: number("new", 9), deletionLines: number("old", 10) };

it("shows new lines with the removed ones next to them, under their own numbers", () => {
  const diff = cutPiece(file, text, { side: "new", from: 3, to: 5 });

  expect(diff.hunks).toMatchObject([{ deletionStart: 3, additionStart: 3 }]);
  expect(diff.deletionLines).toEqual(["old 3\n", "old 4\n", "new 4\n", "new 5\n"]);
  expect(diff.additionLines).toEqual(["new 3\n", "new 4\n", "new 5\n"]);
});

it("shows removed lines alone", () => {
  const diff = cutPiece(file, text, { side: "old", from: 4, to: 4 });

  expect(diff.hunks).toMatchObject([{ deletionStart: 4 }]);
  expect(diff.deletionLines).toEqual(["old 4\n"]);
  expect(diff.additionLines).toEqual([]);
});
