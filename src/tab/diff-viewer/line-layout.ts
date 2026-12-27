import type { Entry } from "./screen-lines";

// The viewer wraps lines itself rather than leaving it to the browser, so that the height of every line of code is
// known before it is drawn: the line height is fixed, and the code font is asked for the width of a character without
// the line being drawn. Only notes are measured in the page.

/** The height of a fold's separator in px, set explicitly so it is known before drawing. */
export const FOLD_HEIGHT = 48;

/** Where every entry stands. `tops[i]` is the top of entry `i`, in px from the top of the viewer. */
export interface Layout {
  entries: readonly Entry[];
  tops: ArrayLike<number>;
  height: number;
}

const TAB_SIZE = 4;
/** The rest of a wrapped line stands this many columns deeper than the indent of its beginning. */
const HANG_DEPTH = 2;
/** The browser skips a tab stop that is nearer than this many columns. */
const MIN_TAB_WIDTH = 0.5;
/** A line may pass the column by this much, because the sum of fractional widths is not exact. */
const TOLERANCE = 0.01;
/** Code points that are drawn together with their neighbours: ⚠️ and 1️⃣ are wider than the sum of theirs. */
const JOINED = /[\p{M}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d]/u;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The width of a character in columns, that is, in widths of `0`; may be a fraction. It is not asked about tabs. */
export type WidthOf = (char: string) => number;

/** The characters of `text` as the reader sees them. Splitting by graphemes is slow, so other lines go by code points. */
function splitCharacters(text: string): Iterable<string> {
  return JOINED.test(text) ? Array.from(graphemes.segment(text), ({ segment }) => segment) : text;
}

/** The columns `char` takes when it starts at `column`: a tab reaches a multiple of 4. */
function measureChar(char: string, column: number, widthOf: WidthOf): number {
  if (char !== "\t") return widthOf(char);
  const width = TAB_SIZE - (column % TAB_SIZE);
  return width < MIN_TAB_WIDTH ? width + TAB_SIZE : width;
}

/** The columns `text` takes on one unwrapped screen line. */
export function measureColumns(text: string, widthOf: WidthOf): number {
  let column = 0;
  for (const char of splitCharacters(text)) column += measureChar(char, column, widthOf);
  return column;
}

/** Offsets at which a line goes on in the next screen line: after a space or a tab, or inside a word longer than the column. */
export function wrapLine(text: string, columns: number, widthOf: WidthOf): number[] {
  const hang = limitHang(text, columns);
  const breaks: number[] = [];
  // `column` counts from the start of the text on the screen line, where its tab stops begin; `indent` is the hang.
  let [indent, column, start, offset] = [0, 0, 0, 0];
  let space = { offset: -1, column: 0 };
  for (const char of splitCharacters(text)) {
    let width = measureChar(char, column, widthOf);
    if (indent + column + width > columns + TOLERANCE && offset > start && char !== " ") {
      const isAtSpace = space.offset > start;
      start = isAtSpace ? space.offset : offset;
      breaks.push(start);
      [indent, column] = [hang, isAtSpace ? column - space.column : 0];
      // A tab that opens the next screen line reaches a tab stop counted from there.
      width = measureChar(char, column, widthOf);
    }
    column += width;
    offset += char.length;
    if (char === " " || char === "\t") space = { offset, column };
  }
  return breaks;
}

/** The indent of a screen line that continues a wrapped one, in columns. */
export function measureHang(text: string): number {
  let indent = 0;
  for (const char of text) {
    if (char === " ") indent++;
    else if (char === "\t") indent += TAB_SIZE - (indent % TAB_SIZE);
    else break;
  }
  return indent + HANG_DEPTH;
}

/** The hang that a continuation of `text` gets in a column of `columns`: at most half of it. */
export function limitHang(text: string, columns: number): number {
  return Math.min(measureHang(text), Math.floor(columns / 2));
}

/**
 * `heightOf` is the height of a cell in px by its row; a pair is as high as its higher cell, a fold is `FOLD_HEIGHT`.
 * Notes are prose in a proportional font, so their heights are measured: `noteHeights` has them by the key of the entry.
 */
export function layOut(
  entries: readonly Entry[],
  heightOf: (row: number) => number,
  noteHeights: ReadonlyMap<string, number> = new Map(),
): Layout {
  const tops = new Float64Array(entries.length + 1);
  for (const [index, entry] of entries.entries()) {
    let height = FOLD_HEIGHT;
    if ("line" in entry) {
      const { old, new: added } = entry.line;
      height = Math.max(old === null ? 0 : heightOf(old), added === null || added === old ? 0 : heightOf(added));
    } else if ("notes" in entry) {
      height = noteHeights.get(entry.key) ?? 0;
    }
    tops[index + 1] = tops[index]! + height;
  }
  return { entries, tops, height: tops[entries.length]! };
}

/** The entry that covers the height `y`; -1 when there are no entries. */
export function findEntryAt({ entries, tops }: Layout, y: number): number {
  if (entries.length === 0) return -1;
  let [low, high] = [0, entries.length - 1];
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (tops[middle]! <= y) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** The entry that shows `row`: the fold that hides it, or -1 when no entry has it. */
export function findRow({ entries }: Layout, row: number): number {
  return entries.findIndex((entry) =>
    "fold" in entry
      ? row >= entry.fold.first && row <= entry.fold.last
      : "line" in entry && (entry.line.old === row || entry.line.new === row),
  );
}
