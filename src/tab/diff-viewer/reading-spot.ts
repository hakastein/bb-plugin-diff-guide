import type { ReadingSpot } from "../components/scroll-anchor";
import { findEntryAt, findRow, type Layout } from "./line-layout";
import type { Entry, ScreenLine } from "./screen-lines";

export interface SpotLayout extends Layout {
  lineHeight: number;
  breaksOf(row: number): readonly number[];
}

/** The first entry that begins from `y` down to `limit`; when a long line covers all of that, its first screen line there. */
export function findSpot(layout: SpotLayout, y: number, limit: number): { spot: ReadingSpot; top: number } | null {
  const { entries, tops, lineHeight } = layout;
  const covering = findEntryAt(layout, y);
  if (covering < 0) return null;
  const next = tops[covering]! < y ? covering + 1 : covering;
  if (next < entries.length && tops[next]! < limit) return { spot: nameEntry(entries[next]!), top: tops[next]! };

  const entry = entries[covering]!;
  const top = tops[covering]!;
  if (!("line" in entry)) return { spot: nameEntry(entry), top };
  const row = findLongerRow(entry.line, layout);
  const breaks = layout.breaksOf(row);
  const line = Math.min(Math.ceil((y - top) / lineHeight), breaks.length);
  return { spot: { row, start: breaks[line - 1] ?? 0 }, top: top + line * lineHeight };
}

/** Where a spot stands in a new layout; notes that are gone give the row they stood above. */
export function findSpotTop(layout: SpotLayout, { row, start }: ReadingSpot): number | null {
  const { entries, tops, lineHeight } = layout;
  const index = findRow(layout, row);
  if (index < 0) return null;
  const above = entries[index - 1];
  if (start === "notes") return tops[above && "notes" in above ? index - 1 : index]!;
  if (start === 0 || !("line" in entries[index]!)) return tops[index]!;
  return tops[index]! + layout.breaksOf(row).filter((at) => at <= start).length * lineHeight;
}

function nameEntry(entry: Entry): ReadingSpot {
  if ("notes" in entry) return { row: entry.notes.row, start: "notes" };
  return { row: "fold" in entry ? entry.fold.first : (entry.line.old ?? entry.line.new)!, start: 0 };
}

function findLongerRow({ old, new: added }: ScreenLine, { breaksOf }: SpotLayout): number {
  if (old === null || added === null) return (old ?? added)!;
  return breaksOf(added).length > breaksOf(old).length ? added : old;
}
