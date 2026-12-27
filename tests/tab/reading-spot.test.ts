import { describe, expect, it } from "vitest";
import { listOpenedRows, listRouteRows, toDiffItems, type DiffItem } from "../../src/tab/diff/diff-items";
import type { PlacedNotes } from "../../src/tab/diff/place-notes";
import { layOut } from "../../src/tab/diff-viewer/line-layout";
import { findSpot, findSpotTop, type SpotLayout } from "../../src/tab/diff-viewer/reading-spot";
import { layOutLines, type Entry } from "../../src/tab/diff-viewer/screen-lines";
import { readFile } from "./read-file";

const LINE = 20;
const NOTES = 30;

function layOutSpots(entries: readonly Entry[], breaks: Record<number, number[]> = {}): SpotLayout {
  const breaksOf = (row: number) => breaks[row] ?? [];
  const noteHeights = new Map(entries.flatMap((entry) => ("notes" in entry ? [[entry.key, NOTES] as const] : [])));
  const layout = layOut(entries, (row) => (1 + breaksOf(row).length) * LINE, noteHeights);
  return { ...layout, lineHeight: LINE, breaksOf };
}

const line = (old: number | null, added: number | null): Entry => ({
  key: `${old} ${added}`,
  line: { old, new: added },
});

const LONG_LINES = layOutSpots(
  [
    { key: "notes 0", notes: { row: 0, cells: { old: [], new: [] } } },
    line(0, 0),
    line(1, 2),
    { key: "fold 3 6", fold: { first: 3, last: 6, changedLines: 0 } },
    line(7, 8),
  ],
  { 2: [10, 20, 30, 40], 7: [12, 24] },
);

describe("findSpot", () => {
  it.each([
    ["notes at the top of the screen", 0, 500, { spot: { row: 0, start: "notes" }, top: 0 }],
    ["the first line that begins on the screen", 10, 500, { spot: { row: 0, start: 0 }, top: 30 }],
    ["a separator", 150, 500, { spot: { row: 3, start: 0 }, top: 150 }],
    ["a screen line of the longer added cell", 51, 150, { spot: { row: 2, start: 10 }, top: 70 }],
    ["a screen line that begins at the top edge", 90, 140, { spot: { row: 2, start: 20 }, top: 90 }],
    ["a screen line of the longer removed cell", 199, 250, { spot: { row: 7, start: 12 }, top: 218 }],
  ])("holds %s", (_, y, limit, expected) => {
    expect(findSpot(LONG_LINES, y, limit)).toEqual(expected);
  });
});

describe("findSpotTop", () => {
  it("tells notes, lines, screen lines and separators apart", () => {
    const spots = [
      { row: 0, start: "notes" },
      { row: 0, start: 0 },
      { row: 2, start: 0 },
      { row: 2, start: 20 },
      { row: 2, start: 25 },
      { row: 1, start: "notes" },
      { row: 5, start: 0 },
      { row: 9, start: 0 },
    ] as const;

    expect(spots.map((spot) => findSpotTop(LONG_LINES, spot))).toEqual([0, 30, 50, 90, 90, 50, 150, null]);
  });

  it("finds the character again after the columns and the wrapping change", () => {
    const { rows } = readFile([" a", "-b", "+c"]);
    const whole = [{ rows: { from: 0, to: 2 } }];
    const [narrow, wide, unwrapped] = [{ 2: [10, 20, 30] }, { 2: [25] }, {}];
    const topOf = (style: "split" | "unified", breaks: Record<number, number[]>) =>
      findSpotTop(layOutSpots(layOutLines(rows, whole, style).entries, breaks), { row: 2, start: 30 });

    expect([
      topOf("split", narrow),
      topOf("split", wide),
      topOf("split", unwrapped),
      topOf("unified", narrow),
      topOf("unified", wide),
    ]).toEqual([80, 40, 20, 100, 60]);
  });

  it("keeps the place of notes above a separator when opening it moves them to their rows", () => {
    const { rows } = readFile([
      "+own",
      ...Array.from({ length: 8 }, (_, i) => ` same ${i}`),
      "+other",
      ...Array.from({ length: 3 }, (_, i) => ` after ${i}`),
    ]);
    const placed: PlacedNotes[] = [{ row: 9, side: "new", notes: [{ route: "b", title: "b", text: "About b" }] }];
    const shown = listRouteRows(rows, ["+1"]);
    const folded = toDiffItems(rows, shown);
    const fold = folded.flatMap((item) => ("fold" in item ? [item.fold] : []))[0]!;
    const opened = toDiffItems(rows, new Set([...shown, ...listOpenedRows(rows, fold, "all")]));
    const lay = (items: readonly DiffItem[]) => layOutSpots(layOutLines(rows, items, "unified", placed).entries);

    const held = findSpot(lay(folded), 4 * LINE, 500)!;

    expect(held?.top).toBe(4 * LINE);
    expect(findSpotTop(lay(folded), held.spot)).toBe(4 * LINE);
    expect(findSpotTop(lay(opened), held.spot)).toBe(4 * LINE);
  });
});
