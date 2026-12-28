import { describe, expect, it } from "vitest";
import { listLines } from "../../src/domain/line-range";
import type { ChangedLine } from "../../src/domain/piece";
import {
  listChangedRows,
  listOpenedRows,
  listPieceItems,
  listRouteRows,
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
    ...["fold 0-6", "7-14", "fold 15-20", "21-29"],
  ]);
});

it.each([
  [2, ["0-9"]],
  [3, ["0-3", "fold 4-6", "7-10"]],
])("folds unchanged code between two changes only from three lines on: %i", (hidden, items) => {
  expect(showChanges(["+new", ...same(6 + hidden), "+new"])).toEqual(items);
});

it.each([
  [2, ["0-5"]],
  [3, ["0-1", "fold 2-4", "5-6"]],
])("folds the changes of other routes only from three lines on: %i", (hidden, items) => {
  const { rows } = readFile(["+own", " 1", ...Array<string>(hidden).fill("+other"), " 2", "+own"]);

  expect(toDiffItems(rows, listRouteRows(rows, ["+1", `+${hidden + 4}`])).map(describeItem)).toEqual(items);
});

it("opens a long fold by a hundred lines at the pressed end", () => {
  const { rows } = readFile(same(500));
  const long = { first: 10, last: 400, changedLines: 0, routes: 0 };

  expect(listOpenedRows(rows, long, "start")).toEqual(listLines({ from: 10, to: 109 }));
  expect(listOpenedRows(rows, long, "end")).toEqual(listLines({ from: 301, to: 400 }));
  expect(listOpenedRows(rows, long, "both")).toEqual(
    [
      { from: 10, to: 109 },
      { from: 301, to: 400 },
    ].flatMap(listLines),
  );
  expect(listOpenedRows(rows, long, "all")).toEqual(listLines({ from: 10, to: 400 }));
  expect(listOpenedRows(rows, { first: 10, last: 40, changedLines: 0, routes: 0 }, "start")).toEqual(
    listLines({ from: 10, to: 40 }),
  );
});

it("shows key code with the removed lines next to it and nothing around", () => {
  const { rows } = readFile([" 1", " 2", "-3", "-4", "+3", " 4", " 5", " 6"]);

  expect(listPieceItems(rows, { side: "new", from: 3, to: 5 }).map(describeItem)).toEqual(["2-6"]);
  expect(listPieceItems(rows, { side: "old", from: 4, to: 4 }).map(describeItem)).toEqual(["3-3"]);
});

describe("a file shared by routes", () => {
  const { rows } = readFile([
    ...[" 1", "+own", "+other", "+own"],
    ...same(9),
    ...["-other", "-other", "+other"],
    ...same(12),
    "+own",
    ...same(5),
    ...["-other", "+other"],
  ]);
  const own: ChangedLine[] = ["+2", "+4", "+27"];
  const show = (lines: readonly ChangedLine[], ...opened: number[]) =>
    toDiffItems(rows, listRouteRows(rows, lines).union(new Set(opened)));
  const folds = show(own).flatMap((item) => ("fold" in item ? [item.fold] : []));

  it("folds the changes of other routes with the code around them", () => {
    expect(show(own).map(describeItem)).toEqual(["0-6", "fold 7-24", "25-31", "fold 32-35"]);
  });

  it("counts the added and removed lines of a fold", () => {
    expect(folds.map(({ changedLines }) => changedLines)).toEqual([3, 2]);
  });

  it("counts the routes of a fold, each once, and a shared line for both of its routes", () => {
    const owned: ChangedLine[][] = [own, ["+3", "-11", "-12", "+14", "-30"], ["+3", "-30"], ["+33"]];
    const items = toDiffItems(rows, listRouteRows(rows, own), owned);

    expect(items.flatMap((item) => ("fold" in item ? [item.fold.routes] : []))).toEqual([1, 3]);
  });

  it.each(["start", "end", "both", "all"] as const)("opens the changes of a fold at once with %s", (part) => {
    expect(show(own, ...listOpenedRows(rows, folds[0]!, part)).map(describeItem)).toEqual([
      ...["0-6", "fold 7-9", "10-18", "fold 19-24", "25-31", "fold 32-35"],
    ]);
  });

  it("shows every change when all or none of them are of the route", () => {
    const all: ChangedLine[] = [...own, "+3", "+14", "+33", "-11", "-12", "-30"];
    const changed = toDiffItems(rows, listChangedRows(rows));

    expect(show([])).toEqual(changed);
    expect(show(all)).toEqual(changed);
  });
});

it.each([
  ["added", "+"],
  ["deleted", "-"],
] as const)("folds the beginning and the end of a file that is %s when another route has them", (kind, sign) => {
  const { rows } = readFile(
    listLines({ from: 1, to: 9 }).map((line) => `${sign}${line}`),
    { kind },
  );

  const mark = (...lines: number[]) => lines.map((line): ChangedLine => `${sign}${line}`);
  const own = mark(4, 5, 6);

  expect(toDiffItems(rows, listRouteRows(rows, own), [own, mark(1, 2, 3, 7, 8, 9)])).toEqual([
    { fold: { first: 0, last: 2, changedLines: 3, routes: 1 } },
    { rows: { from: 3, to: 5 } },
    { fold: { first: 6, last: 8, changedLines: 3, routes: 1 } },
  ]);
});
