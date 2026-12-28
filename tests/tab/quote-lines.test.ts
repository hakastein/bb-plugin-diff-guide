import { applyPatch, parsePatch } from "diff";
import { expect, it } from "vitest";
import type { ChangedFile } from "../../src/domain/diff";
import { readSelectedCode, readSpanText, type Column, type SelectedCode } from "../../src/tab/diff/code-span";
import { listChangedRows, listRouteRows, toDiffItems } from "../../src/tab/diff/diff-items";
import { quoteLines } from "../../src/tab/diff/quote-lines";
import { readFile } from "./read-file";

const same = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ` same ${from + i}`);

/** Rows 2-4 and 28 are changed; rows 8-24 are folded. */
const LINES = [...same(0, 1), "-old 2", "-old 3", "+new 4", ...same(5, 27), "+new 28", ...same(29, 30)];

function open(lines: readonly string[] = LINES, changes: Partial<ChangedFile> = {}) {
  const diff = readFile(lines, changes);
  return { diff, items: toDiffItems(diff.rows, listChangedRows(diff.rows)) };
}

function quote(from: number, to: number, selected: Partial<SelectedCode> = {}, { diff, items } = open()) {
  return quoteLines(diff, items, { column: "unified", rows: { from, to }, fragment: null, ...selected })?.split("\n");
}

const wrap = (...lines: string[]) => ["```diff", "--- a/a.ts", "+++ b/a.ts", ...lines, "```"];

it("numbers a line on the sides it is on", () => {
  expect(quote(3, 3)).toEqual(wrap("@@ -4,1 +2,0 @@", "-old 3"));
  expect(quote(28, 28)).toEqual(wrap("@@ -27,0 +27,1 @@", "+new 28"));
  expect(quote(5, 5)).toEqual(wrap("@@ -5,1 +4,1 @@", " same 5"));
});

it("leaves out the folded lines between two changes", () => {
  expect(quote(4, 28)).toEqual(
    wrap(
      ...["@@ -5,3 +3,4 @@", "+new 4", " same 5", " same 6", " same 7"],
      ...["@@ -25,3 +24,4 @@", " same 25", " same 26", " same 27", "+new 28"],
    ),
  );
});

it("quotes one column of two", () => {
  expect(quote(1, 5, { column: "old" })).toEqual(wrap("@@ -2,4 +2,2 @@", " same 1", "-old 2", "-old 3", " same 5"));
  expect(quote(1, 5, { column: "new" })).toEqual(wrap("@@ -2,2 +2,3 @@", " same 1", "+new 4", " same 5"));
});

it("names both paths of a renamed file and none for the missing side", () => {
  const name = (changes: Partial<ChangedFile>) => quote(4, 4, {}, open(LINES, changes))?.slice(1, 3);

  expect(name({ kind: "renamed", oldPath: "old.ts" })).toEqual(["--- a/old.ts", "+++ b/a.ts"]);
  expect(name({ kind: "added" })?.[0]).toBe("--- /dev/null");
  expect(name({ kind: "deleted" })?.[1]).toBe("+++ /dev/null");
});

it("names the selected part of a line", () => {
  expect(quote(4, 4, { fragment: "new" })?.at(-1)).toBe("Выделено: `new`");
  expect(quote(4, 4, { fragment: "`a`" })?.at(-1)).toBe("Выделено: `` `a` ``");
});

it("writes a fence longer than the ones in the code", () => {
  const lines = quote(0, 0, {}, open(["+```ts"]));

  expect(lines?.at(0)).toBe("````diff");
  expect(lines?.at(-1)).toBe("````");
});

it("writes a patch that applies to the old side", () => {
  const { diff, items } = open([" a", "+b", " ", "-c", "+d"]);
  const block = quoteLines(diff, items, { column: "unified", rows: { from: 0, to: 4 }, fragment: null }) ?? "";
  const [patch] = parsePatch(block.replaceAll(/^```.*\n?/gm, ""));

  expect(patch && applyPatch("a\n\nc\n", patch)).toBe("a\nb\n\nd\n");
});

it("has nothing to quote when the selected lines are folded", () => {
  expect(quote(12, 14)).toBeUndefined();
});

const span = (column: Column, start: [row: number, offset: number], end: [row: number, offset: number]) => ({
  column,
  start: { row: start[0], offset: start[1] },
  end: { row: end[0], offset: end[1] },
  isBackward: false,
});

it("takes a part of a line for a fragment and a whole line for a line", () => {
  const { diff, items } = open();
  const read = (from: number, to: number) => readSelectedCode(diff, items, span("unified", [4, from], [4, to]));

  expect(read(0, 3)).toMatchObject({ rows: { from: 4, to: 4 }, fragment: "new" });
  expect(read(0, 5)).toMatchObject({ rows: { from: 4, to: 4 }, fragment: null });
  expect(read(3, 4)).toBeNull();
});

it("leaves out the lines at the ends of which nothing is selected", () => {
  const { diff, items } = open();

  expect(readSelectedCode(diff, items, span("unified", [2, 5], [6, 0]))?.rows).toEqual({ from: 3, to: 5 });
});

it("copies the shown code of a column from the first selected character to the last", () => {
  const { diff, items } = open();

  expect(readSpanText(diff, items, span("new", [4, 4], [26, 4]))).toBe("4\nsame 5\nsame 6\nsame 7\nsame 25\nsame");
});

it("leaves the folded changes of other routes out of a quote and a copy", () => {
  const diff = readFile([" same", "+own 1", "-other", "+other", "+other", "+own 2"]);
  const items = toDiffItems(diff.rows, listRouteRows(diff.rows, ["+2", "+5"]));
  const block = quoteLines(diff, items, { column: "unified", rows: { from: 0, to: 5 }, fragment: null });

  expect(block?.split("\n")).toEqual(wrap("@@ -1,1 +1,2 @@", " same", "+own 1", "@@ -2,0 +5,1 @@", "+own 2"));
  expect(readSpanText(diff, items, span("unified", [0, 0], [5, 5]))).toBe("same\nown 1\nown 2");
});
