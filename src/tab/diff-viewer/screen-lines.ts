import { listLines, type LineRange } from "../../domain/line-range";
import type { Side } from "../../domain/piece";
import type { DiffItem, Fold } from "../diff/diff-items";
import type { Row } from "../diff/diff-rows";
import { joinNotes, type CodeNote, type PlacedNotes } from "../diff/place-notes";
import type { DiffStyle } from "../state/use-diff-style";

/** The rows in the old and the new cell of a screen line; an unchanged row is in both. */
export type ScreenLine = Record<Side, number | null>;

/** Notes above the line that shows `row`, by the column they stand in, or above the fold that begins with it. */
export type NoteRow = { row: number } & ({ cells: Record<Side, CodeNote[]> } | { overFold: CodeNote[] });

/**
 * What the viewer stacks from top to bottom: a pair of cells, a single cell, a fold, or notes. `key` names its rows, so
 * it stays the same when a fold opens elsewhere. `row` is the first row of its line or fold; notes have that of what
 * they stand above.
 */
export type Entry = { key: string; row: number } & ({ line: ScreenLine } | { fold: Fold } | { notes: NoteRow });

const CHUNK = 50;

interface ScreenLayout {
  entries: Entry[];
  partners: ReadonlyMap<number, number>;
}

export function layOutLines(
  rows: readonly Row[],
  items: readonly DiffItem[],
  style: DiffStyle,
  placed: readonly PlacedNotes[] = [],
): ScreenLayout {
  const partners = new Map<number, number>();
  const placedAt = Map.groupBy(placed, ({ row }) => row);
  const entries = items.flatMap((item): Entry[] => {
    if ("fold" in item) {
      const { fold } = item;
      const hidden = placed.filter(({ row }) => row >= fold.first && row <= fold.last);
      const row = fold.first;
      const entry = { key: `fold ${row} ${fold.last}`, row, fold };
      return hidden.length > 0 ? [toNoteEntry(row, { row, overFold: mergeNotes(hidden) }), entry] : [entry];
    }
    const pairs = pairRows(rows, item.rows);
    for (const { old, new: added } of pairs) {
      if (old === null || added === null || old === added) continue;
      partners.set(old, added).set(added, old);
    }
    const lines =
      style === "split"
        ? pairs
        : listLines(item.rows).map((index) => {
            const { sign } = rows[index]!;
            return { old: sign === "+" ? null : index, new: sign === "-" ? null : index };
          });
    return lines.flatMap((line) => {
      const row = (line.old ?? line.new)!;
      const entry = { key: `${line.old} ${line.new}`, row, line };
      const cells = line.old === line.new ? [line.old] : [line.old, line.new];
      const above = cells.flatMap((row) => (row === null ? [] : (placedAt.get(row) ?? [])));
      if (above.length === 0) return [entry];
      const pick = (side: Side) => mergeNotes(above.filter((at) => at.side === side));
      return [toNoteEntry(row, { row: above[0]!.row, cells: { old: pick("old"), new: pick("new") } }), entry];
    });
  });
  return { entries, partners };
}

/** Splits entries by the rows they stand at, so that opening a fold leaves the chunks away from it as they are. */
export function groupEntries(entries: readonly Entry[]): Map<number, Entry[]> {
  return Map.groupBy(entries, ({ row }) => Math.floor(row / CHUNK));
}

function toNoteEntry(row: number, notes: NoteRow): Entry {
  return { key: `notes ${notes.row}`, row, notes };
}

function mergeNotes(placed: readonly PlacedNotes[]): CodeNote[] {
  return joinNotes(placed.flatMap(({ notes }) => notes));
}

function pairRows(rows: readonly Row[], { from, to }: LineRange): ScreenLine[] {
  const lines: ScreenLine[] = [];
  let removed: number[] = [];
  let added: number[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) {
      lines.push({ old: removed[i] ?? null, new: added[i] ?? null });
    }
    removed = [];
    added = [];
  };
  for (const index of listLines({ from, to })) {
    const { sign } = rows[index]!;
    if (sign === "-") removed.push(index);
    else if (sign === "+") added.push(index);
    else {
      flush();
      lines.push({ old: index, new: index });
    }
  }
  flush();
  return lines;
}
