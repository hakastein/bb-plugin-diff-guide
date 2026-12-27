import { expect, it } from "vitest";
import { listLines } from "../../src/domain/line-range";
import {
  listChangedRows,
  listOpenedRows,
  listPieceItems,
  toDiffItems,
  type DiffItem,
} from "../../src/tab/diff/diff-items";
import { readFile } from "./read-file";

const same = (count: number) => Array.from({ length: count }, (_, i) => ` line ${i}`);
const describeItem = (item: DiffItem) =>
  "fold" in item ? `fold ${item.fold.first}-${item.fold.last}` : `${item.rows.from}-${item.rows.to}`;
const showChanges = (lines: readonly string[]) => {
  const { rows } = readFile(lines);
  return toDiffItems(rows, listChangedRows(rows)).map(describeItem);
};

it("folds the unchanged code further than three lines from a change", () => {
  expect(showChanges([...same(10), "-old", "+new", ...same(12), "+new", ...same(5)])).toEqual([
    ...["fold 0-6", "7-14", "fold 15-20", "21-27", "fold 28-29"],
  ]);
});

it("shows a line instead of a separator that hides nothing else", () => {
  expect(showChanges([...same(4), "+new", ...same(7), "+new", ...same(4)])).toEqual(["0-16"]);
});

it("opens a long fold by a hundred lines at the pressed end", () => {
  const long = { first: 10, last: 400 };

  expect(listOpenedRows(long, "start")).toEqual(listLines({ from: 10, to: 109 }));
  expect(listOpenedRows(long, "end")).toEqual(listLines({ from: 301, to: 400 }));
  expect(listOpenedRows(long, "both")).toHaveLength(200);
  expect(listOpenedRows(long, "all")).toHaveLength(391);
  expect(listOpenedRows({ first: 10, last: 40 }, "start")).toEqual(listLines({ from: 10, to: 40 }));
});

it("shows key code with the removed lines next to it and nothing around", () => {
  const { rows } = readFile([" 1", " 2", "-3", "-4", "+3", " 4", " 5", " 6"]);

  expect(listPieceItems(rows, { side: "new", from: 3, to: 5 }).map(describeItem)).toEqual(["2-6"]);
  expect(listPieceItems(rows, { side: "old", from: 4, to: 4 }).map(describeItem)).toEqual(["3-3"]);
});
