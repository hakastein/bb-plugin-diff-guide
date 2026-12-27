import { expect, it } from "vitest";
import { listChangedRows, listOpenedRows, toDiffItems, type DiffItem } from "../../src/tab/diff/diff-items";
import { layOutLines, type Entry } from "../../src/tab/diff-viewer/screen-lines";
import { readFile } from "./read-file";

const { rows } = readFile([" a", "-b", "-c", "-d", "+e", " f", "+g"]);
const whole = [{ rows: { from: 0, to: 6 } }];
const listCells = (entries: readonly Entry[]) =>
  entries.flatMap((entry) => ("line" in entry ? [[entry.line.old, entry.line.new]] : []));

it("puts added lines next to the removed ones in two columns", () => {
  const { entries, partners } = layOutLines(rows, whole, "split");

  expect(listCells(entries)).toEqual([[0, 0], [1, 4], [2, null], [3, null], [5, 5], [null, 6]]); // prettier-ignore
  expect([...partners]).toEqual([[1, 4], [4, 1]]); // prettier-ignore
});

it("keeps the order of the diff in one column", () => {
  const { entries, partners } = layOutLines(rows, whole, "unified");

  expect(listCells(entries).map(([old, added]) => old ?? added)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  expect(partners.get(1)).toBe(4);
});

it("pairs only lines that are shown together", () => {
  const items = [{ rows: { from: 0, to: 1 } }, { rows: { from: 4, to: 6 } }];
  const { entries, partners } = layOutLines(rows, items, "split");

  expect(listCells(entries)).toEqual([[0, 0], [1, null], [null, 4], [5, 5], [null, 6]]); // prettier-ignore
  expect(partners.size).toBe(0);
});

it("puts a fold between the lines it separates", () => {
  const items: DiffItem[] = [
    { rows: { from: 0, to: 1 } },
    { fold: { first: 2, last: 3, changedLines: 2 } },
    { rows: { from: 4, to: 6 } },
  ];
  const { entries } = layOutLines(rows, items, "split");

  expect(entries.map((entry) => ("fold" in entry ? entry.fold.first : "line"))).toEqual(["line", "line", 2, "line", "line", "line"]); // prettier-ignore
});

/** Rows 3 and 300 are changed; rows 7-296 are folded. */
const LONG = readFile([
  ...Array.from({ length: 3 }, (_, i) => ` same ${i}`),
  "+new 3",
  ...Array.from({ length: 296 }, (_, i) => ` same ${i + 4}`),
  "+new 300",
  ...Array.from({ length: 3 }, (_, i) => ` same ${i + 301}`),
]).rows;

it.each(["unified", "split"] as const)(
  "names an entry by its rows, so a fold opened elsewhere keeps it (%s)",
  (style) => {
    const folded = toDiffItems(LONG, listChangedRows(LONG));
    const fold = folded.flatMap((item) => ("fold" in item ? [item.fold] : []))[0]!;
    const opened = toDiffItems(LONG, new Set([...listChangedRows(LONG), ...listOpenedRows(LONG, fold, "start")]));
    const [before, after] = [folded, opened].map((items) => layOutLines(LONG, items, style).entries.map((e) => e.key));

    expect(before!.length).toBeGreaterThan(10);
    expect(new Set(after).size).toBe(after!.length);
    expect(after!.slice(0, 7)).toEqual(before!.slice(0, 7));
    expect(after!.slice(-7)).toEqual(before!.slice(-7));
  },
);
