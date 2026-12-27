import type { Entry } from "./screen-lines";

/** The height of a fold's separator in px, set explicitly so it is known before drawing. */
export const FOLD_HEIGHT = 48;

/** Where every entry stands. `tops[i]` is the top of entry `i`, in px from the top of the viewer. */
export interface Layout {
  entries: readonly Entry[];
  tops: ArrayLike<number>;
  height: number;
}

/** Offsets at which a line goes on in the next screen line: after a space or a tab, or inside a word longer than the column. */
export function wrapLine(text: string, columns: number): number[] {
  return [];
}

/** The indent of a screen line that continues a wrapped one, in columns. */
export function measureHang(text: string): number {
  return 0;
}

/** `heightOf` is the height of a cell in px by its row; a pair is as high as its higher cell, a fold is `FOLD_HEIGHT`. */
export function layOut(entries: readonly Entry[], heightOf: (row: number) => number): Layout {
  return { entries, tops: [], height: 0 };
}

/** The entry that covers the height `y`; -1 when there are no entries. */
export function findEntryAt(layout: Layout, y: number): number {
  return 0;
}

/** The entry that shows `row`: the fold that hides it, or -1 when no entry has it. */
export function findRow(layout: Layout, row: number): number {
  return -1;
}
