import { describe, expect, it } from "vitest";
import { listChangedRows, listOpenedRows, toDiffItems } from "../../src/tab/diff/diff-items";
import {
  FOLD_HEIGHT,
  findEntryAt,
  findRow,
  layOut,
  measureColumns,
  measureHang,
  wrapLine,
  type Layout,
} from "../../src/tab/diff-viewer/line-layout";
import { layOutLines, type Entry } from "../../src/tab/diff-viewer/screen-lines";
import { readFile } from "./read-file";

const oneColumn = () => 1;
const take = (widths: Record<string, number>) => (char: string) => widths[char] ?? 1;

describe("wrapLine", () => {
  it("goes on in the next screen line only when the text passes the column", () => {
    expect(wrapLine("a".repeat(10), 10, oneColumn)).toEqual([]);
    expect(wrapLine("a".repeat(11), 10, oneColumn)).toEqual([10]);
  });

  it("goes on after a space and keeps the space at the end of the line", () => {
    expect(wrapLine("aaaa bbbb cccc", 10, oneColumn)).toEqual([10]);
    expect(wrapLine("aaaa bbbbb cccc", 10, oneColumn)).toEqual([11]);
  });

  it("cuts a word longer than the column, with the indent of a continuation", () => {
    expect(wrapLine("x".repeat(25), 10, oneColumn)).toEqual([10, 18]);
    expect(wrapLine("ab cdefghij", 8, oneColumn)).toEqual([3, 9]);
  });

  it("makes a tab reach the next multiple of 4 and goes on after it", () => {
    expect(wrapLine("ab\tcd", 6, oneColumn)).toEqual([]);
    expect(wrapLine("ab\tcdefg", 6, oneColumn)).toEqual([3, 7]);
  });

  it("gives a character the columns `widthOf` gives it, fractions too, and offsets in UTF-16 units", () => {
    const widthOf = take({ "①": 1.5, "😀": 1.5 });

    expect(wrapLine("①".repeat(6), 6, widthOf)).toEqual([4]);
    expect(wrapLine("😀".repeat(5), 6, widthOf)).toEqual([8]);
  });

  it.each([
    ["a combining mark", "\u26A0\uFE0F", 4],
    ["a flag", "\u{1F1E9}\u{1F1EA}", 8],
    ["a skin tone", "\u{1F44D}\u{1F3FD}", 8],
    ["a zero width joiner", "\u{1F469}\u200D\u{1F4BB}", 10],
  ])("measures a character of several code points whole and never cuts it: %s", (_, char, thirdCharacter) => {
    expect(wrapLine(char.repeat(3), 10, take({ [char]: 5 }))).toEqual([thirdCharacter]);
  });

  it("fits a character that ends at the edge of the column, however the sum of fractions rounds", () => {
    const widthOf = take({ "①": 1.4 });

    // Ten widths of 1.4 add up to 14.000000000000002.
    expect(wrapLine("①".repeat(10), 14, widthOf)).toEqual([]);
    expect(wrapLine("①".repeat(11), 14, widthOf)).toEqual([10]);
  });

  it("wraps a short line whose characters are wider than a tab", () => {
    expect(wrapLine("⸻⸻", 8, take({ "⸻": 4.98 }))).toEqual([1]);
  });

  it("never leaves an empty screen line", () => {
    const texts = ["a".repeat(30), "日".repeat(9), "a" + " ".repeat(20) + "b", "    indented text that goes on and on"];
    for (const text of texts) {
      for (const columns of [1, 2, 3, 5, 8, 12]) {
        const breaks = wrapLine(text, columns, take({ 日: 2 }));
        expect(breaks.every((at, i) => at > (breaks[i - 1] ?? 0) && at < text.length)).toBe(true);
      }
    }
    expect(wrapLine("日日", 1, take({ 日: 2 }))).toEqual([1]);
  });

  it("keeps every screen line within the column but for trailing spaces", () => {
    const text = "    const message = `a line of prose, with words and spaces  and a veryveryverylongidentifier here`;";
    for (const columns of [10, 16, 20, 40]) {
      const breaks = wrapLine(text, columns, oneColumn);
      const lines = [0, ...breaks].map((from, i) => text.slice(from, breaks[i] ?? text.length));
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.map((line) => line.trimEnd().length).every((length) => length <= columns)).toBe(true);
    }
  });
});

describe("measureColumns", () => {
  it("adds the widths of the characters and makes a tab reach the next multiple of 4", () => {
    expect(measureColumns("①①①\tb", take({ "①": 1.5 }))).toBe(9);
  });

  it("adds the width of a character of several code points once", () => {
    expect(measureColumns("\u26A0\uFE0F".repeat(2), take({ "\u26A0\uFE0F": 5 }))).toBe(10);
  });

  it("goes past a tab stop that is nearer than half a column, as the browser does", () => {
    // 3.6 columns stand before the tab, so it reaches 8 and not 4.
    expect(measureColumns("①①①\t", take({ "①": 1.2 }))).toBe(8);
  });
});

describe("measureHang", () => {
  const hang = (text: string) => measureHang(text) - measureHang("x");

  it("grows with the indent of the line", () => {
    expect(hang("    x")).toBe(4);
    expect(hang("\tx")).toBe(4);
    expect(hang("  \t  x")).toBe(6);
  });

  it("reaches the next multiple of 4 at a tab after spaces", () => {
    expect(hang(" \tx")).toBe(4);
  });

  it("reads only the leading whitespace", () => {
    expect(hang("a  \t b")).toBe(0);
  });
});

const line = (old: number | null, added: number | null): Entry => ({
  key: `${old} ${added}`,
  line: { old, new: added },
});
const fold = (first: number, last: number): Entry => ({ key: `fold ${first}`, fold: { first, last, changedLines: 0 } });

describe("layOut", () => {
  const heights = new Map([[0, 20], [1, 20], [4, 60], [2, 40], [5, 80]]); // prettier-ignore
  const heightOf = (row: number) => {
    const height = heights.get(row);
    if (height === undefined) throw new Error(`no cell in row ${row}`);
    return height;
  };
  const entries = [line(0, 0), line(1, 4), line(2, null), line(null, 5), fold(6, 9)];

  it("stacks entries: a pair is as high as its higher cell, a fold has a fixed height", () => {
    const layout = layOut(entries, heightOf);

    expect(Array.from({ length: entries.length }, (_, i) => layout.tops[i])).toEqual([0, 20, 80, 120, 200]);
    expect(layout.height).toBe(200 + FOLD_HEIGHT);
    expect(layout.entries).toBe(entries);
  });

  it("moves what stands below notes by their measured height, and by nothing before it is measured", () => {
    const noted = (row: number): Entry => ({ key: `notes ${row}`, notes: { row, cells: { old: [], new: [] } } });
    const layout = layOut(
      [line(0, 0), noted(1), line(1, 4), noted(2), line(2, null), fold(6, 9)],
      heightOf,
      new Map([["notes 1", 37.5]]),
    );

    expect([...Array.from(layout.tops).slice(0, 6), layout.height]).toEqual([0, 20, 57.5, 117.5, 117.5, 157.5, 157.5 + FOLD_HEIGHT]); // prettier-ignore
    expect([1, 2].map((row) => findRow(layout, row))).toEqual([2, 4]);
  });

  it("has no height without entries", () => {
    const layout = layOut([], heightOf);

    expect(layout.entries).toEqual([]);
    expect(layout.height).toBe(0);
    expect(findEntryAt(layout, 0)).toBe(-1);
    expect(findRow(layout, 0)).toBe(-1);
  });

  describe("findEntryAt", () => {
    const layout = layOut([line(0, 0), fold(1, 4), line(5, 5)], (row) => (row === 0 ? 20 : 40));
    // The entries stand at 0, 20 and 20 + FOLD_HEIGHT.

    it("gives the first and the last entry", () => {
      expect(findEntryAt(layout, 0)).toBe(0);
      expect(findEntryAt(layout, layout.height - 1)).toBe(2);
    });

    it("gives the lower entry on the edge between two", () => {
      const edge = 20 + FOLD_HEIGHT;

      expect([findEntryAt(layout, 19), findEntryAt(layout, 20)]).toEqual([0, 1]);
      expect([findEntryAt(layout, edge - 1), findEntryAt(layout, edge)]).toEqual([1, 2]);
    });
  });

  describe("findRow", () => {
    const layout = layOut(entries, heightOf);

    it("finds the entry of a row in either cell", () => {
      expect([0, 1, 4, 2, 5].map((row) => findRow(layout, row))).toEqual([0, 1, 1, 2, 3]);
    });

    it("gives the fold that hides a row, and -1 for a row nobody shows", () => {
      expect([6, 8, 9].map((row) => findRow(layout, row))).toEqual([4, 4, 4]);
      expect([3, 10].map((row) => findRow(layout, row))).toEqual([-1, -1]);
    });
  });
});

describe("opening a fold", () => {
  /** Rows 3 and 300 are changed; rows 7-296 are folded. */
  const { rows } = readFile([
    ...Array.from({ length: 3 }, (_, i) => ` same ${i}`),
    "+new 3",
    ...Array.from({ length: 296 }, (_, i) => ` same ${i + 4}`),
    "+new 300",
    ...Array.from({ length: 3 }, (_, i) => ` same ${i + 301}`),
  ]);
  const heightOf = (row: number) => (row % 7 === 0 ? 60 : 20);

  function layOutDiff(style: "unified" | "split", isOpened: boolean): Layout {
    const changed = listChangedRows(rows);
    const fold = toDiffItems(rows, changed).flatMap((item) => ("fold" in item ? [item.fold] : []))[0]!;
    const shown = isOpened ? new Set([...changed, ...listOpenedRows(rows, fold, "start")]) : changed;
    return layOut(layOutLines(rows, toDiffItems(rows, shown), style).entries, heightOf);
  }
  const topOf = (layout: Layout, row: number) => layout.tops[findRow(layout, row)];

  it.each(["unified", "split"] as const)("keeps the place of the rows above it (%s)", (style) => {
    const [before, after] = [layOutDiff(style, false), layOutDiff(style, true)];
    const above = [0, 1, 2, 3, 4, 5, 6];

    expect(above.map((row) => topOf(before, row))).toEqual([0, 60, 80, 100, 120, 140, 160]);
    expect(above.map((row) => topOf(after, row))).toEqual([0, 60, 80, 100, 120, 140, 160]);
  });

  it.each(["unified", "split"] as const)("moves the rows below it by the height it gains (%s)", (style) => {
    const [before, after] = [layOutDiff(style, false), layOutDiff(style, true)];

    // Rows 7-106 open at 180 and take 15 rows of 60 px and 85 of 20 px.
    expect(topOf(before, 7)).toBe(180);
    expect(topOf(after, 7)).toBe(180);
    expect(topOf(before, 297)).toBe(180 + FOLD_HEIGHT);
    expect(topOf(after, 297)).toBe(180 + 2600 + FOLD_HEIGHT);
  });
});
