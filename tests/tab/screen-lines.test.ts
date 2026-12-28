import { expect, it } from "vitest";
import {
  listChangedRows,
  listOpenedRows,
  listRouteRows,
  toDiffItems,
  type DiffItem,
} from "../../src/tab/diff/diff-items";
import type { CodeNote, PlacedNotes } from "../../src/tab/diff/place-notes";
import { groupEntries, layOutLines, type Entry } from "../../src/tab/diff-viewer/screen-lines";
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
    { fold: { first: 2, last: 3, changedLines: 2, routes: 1 } },
    { rows: { from: 4, to: 6 } },
  ];
  const { entries } = layOutLines(rows, items, "split");

  expect(entries.map((entry) => ("fold" in entry ? entry.fold.first : "line"))).toEqual(["line", "line", 2, "line", "line", "line"]); // prettier-ignore
});

const note = (route: string, text: string | null = `About ${route}`): CodeNote => ({ route, title: route, text });
const placedAt = (row: number, ...notes: CodeNote[]): PlacedNotes => ({ row, side: "new", notes });
const listEntries = (entries: readonly Entry[]) =>
  entries.map((entry) => {
    if ("line" in entry) return [entry.line.old, entry.line.new];
    if ("fold" in entry) return `fold ${entry.fold.first}-${entry.fold.last}`;
    return entry.notes;
  });

it.each([
  [
    "split",
    [[0, 0], { row: 4, cells: { old: [], new: [note("a")] } }, [1, 4], [2, null], [3, null], [5, 5], [null, 6]],
  ],
  [
    "unified",
    [
      [0, 0],
      [1, null],
      [2, null],
      [3, null],
      { row: 4, cells: { old: [], new: [note("a")] } },
      [null, 4],
      [5, 5],
      [null, 6],
    ],
  ],
] as const)("puts a note above the line that shows its row (%s)", (style, expected) => {
  // prettier-ignore
  expect(listEntries(layOutLines(rows, whole, style, [placedAt(4, note("a"))]).entries)).toEqual(expected);
});

it("puts the notes of both sides of a line in one place and keeps the pairs", () => {
  const placed: PlacedNotes[] = [{ row: 1, side: "old", notes: [note("a")] }, placedAt(4, note("b"))];
  const { entries, partners } = layOutLines(rows, whole, "split", placed);

  expect(listEntries(entries)).toEqual([[0, 0], { row: 1, cells: { old: [note("a")], new: [note("b")] } }, [1, 4], [2, null], [3, null], [5, 5], [null, 6]]); // prettier-ignore
  expect([...partners]).toEqual([[1, 4], [4, 1]]); // prettier-ignore
});

/** Row 0 is changed by the open route, rows 9-11 by others; rows 4-14 are folded in the open route. */
const SHARED = readFile([
  "+own",
  ...Array.from({ length: 8 }, (_, i) => ` same ${i}`),
  "+one",
  "+two",
  "+three",
  ...Array.from({ length: 3 }, (_, i) => ` after ${i}`),
]).rows;

function foldAndOpen() {
  const shown = listRouteRows(SHARED, ["+1"]);
  const folded = toDiffItems(SHARED, shown);
  const fold = folded.flatMap((item) => ("fold" in item ? [item.fold] : []))[0]!;
  return { folded, opened: toDiffItems(SHARED, new Set([...shown, ...listOpenedRows(SHARED, fold, "all")])) };
}

it("puts notes without `opensWith` above the separator, one per route, and at their rows once it is open", () => {
  const placed = [
    placedAt(9, note("b", null)),
    placedAt(10, note("b"), note("c", null)),
    placedAt(11, note("b", null)),
  ];
  const { folded, opened } = foldAndOpen();
  const listBelowOwn = (items: readonly DiffItem[]) =>
    listEntries(layOutLines(SHARED, items, "unified", placed).entries).slice(4);

  expect(listBelowOwn(folded)).toEqual([
    { row: expect.any(Number), overFold: [note("b"), note("c", null)] },
    "fold 4-14",
  ]);
  expect(listBelowOwn(opened)).toEqual([
    [4, 4],
    [5, 5],
    [6, 6],
    [7, 7],
    [8, 8], // prettier-ignore
    { row: 9, cells: { old: [], new: [note("b", null)] } },
    [null, 9],
    { row: 10, cells: { old: [], new: [note("b"), note("c", null)] } },
    [null, 10],
    { row: 11, cells: { old: [], new: [note("b", null)] } },
    [null, 11],
    [12, 12],
    [13, 13],
    [14, 14], // prettier-ignore
  ]);
});

const listNotes = (items: readonly DiffItem[], placed: readonly PlacedNotes[]) =>
  layOutLines(SHARED, items, "unified", placed).entries.flatMap((entry) => {
    if (!("notes" in entry)) return [];
    const { notes } = entry;
    const shown = "overFold" in notes ? notes.overFold : [...notes.cells.old, ...notes.cells.new];
    return [{ key: entry.key, isOverFold: "overFold" in notes, routes: shown.map(({ route }) => route) }];
  });

it("shows a note only once the row it opens with is open, wherever the note stands", () => {
  const atShownRow = placedAt(2, { ...note("b"), opensWith: 9 });
  const atFoldedRow = placedAt(10, { ...note("c"), opensWith: 10 });
  const placed = [atShownRow, placedAt(9, note("a")), atFoldedRow];
  const { folded, opened } = foldAndOpen();

  expect(listNotes(folded, placed)).toMatchObject([{ isOverFold: true, routes: ["a"] }]);
  expect(listNotes(folded, [atShownRow, atFoldedRow])).toEqual([]);
  expect(listNotes(opened, placed)).toMatchObject([{ routes: ["b"] }, { routes: ["a"] }, { routes: ["c"] }]);
});

it("changes the key of the notes of a row when another note joins them", () => {
  const placed = [placedAt(2, note("a"), { ...note("b"), opensWith: 9 })];
  const { folded, opened } = foldAndOpen();
  const [before] = listNotes(folded, placed);
  const [after] = listNotes(opened, placed);

  expect([before!.routes, after!.routes]).toEqual([["a"], ["a", "b"]]);
  expect(after!.key).not.toBe(before!.key);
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
    const placed = [placedAt(3, note("a")), placedAt(300, note("b"))];
    const layouts = [folded, opened].map((items) => layOutLines(LONG, items, style, placed).entries);
    const [before, after] = layouts.map((entries) => entries.map((e) => e.key));
    const [noted, notedAfter] = layouts.map((entries) => entries.filter((e) => "notes" in e).map((e) => e.key));

    expect(noted).toHaveLength(2);
    expect(notedAfter).toEqual(noted);

    expect(before!.length).toBeGreaterThan(10);
    expect(new Set(after).size).toBe(after!.length);
    expect(after!.slice(0, 7)).toEqual(before!.slice(0, 7));
    expect(after!.slice(-7)).toEqual(before!.slice(-7));
  },
);

it("gives the entries in their order chunk by chunk, also when a note is for the cell on the far side of a border", () => {
  const file = readFile([
    ...Array.from({ length: 45 }, (_, i) => ` same ${i}`),
    ...Array.from({ length: 3 }, (_, i) => `-old ${i}`),
    ...Array.from({ length: 9 }, (_, i) => `+new ${i}`),
  ]).rows;
  const items = [{ rows: { from: 0, to: file.length - 1 } }];
  const { entries } = layOutLines(file, items, "split", [placedAt(50, note("a"))]);
  const chunks = [...groupEntries(entries).values()];

  expect(chunks).toHaveLength(2);
  expect(chunks.flat()).toEqual(entries);
});

it.each(["unified", "split"] as const)("leaves the chunks away from an opened fold as they are (%s)", (style) => {
  const folded = listChangedRows(LONG);
  const fold = toDiffItems(LONG, folded).flatMap((item) => ("fold" in item ? [item.fold] : []))[0]!;
  const opened = new Set([...folded, ...listOpenedRows(LONG, fold, "start")]);
  const [before, after] = [folded, opened].map((shown) => {
    const chunks = groupEntries(layOutLines(LONG, toDiffItems(LONG, shown), style).entries);
    return new Map([...chunks].map(([chunk, entries]) => [chunk, entries.map((entry) => entry.key)]));
  });

  // Rows 7-106 open; the lines around row 300 are in chunks 5 and 6.
  expect([...before!.keys()]).toEqual([0, 5, 6]);
  expect([...after!.keys()]).toEqual([0, 1, 2, 5, 6]);
  expect([after!.get(5), after!.get(6)]).toEqual([before!.get(5), before!.get(6)]);
});
