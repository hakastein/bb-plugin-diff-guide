import { listLines, type LineRange } from "../../domain/line-range";
import type { Side } from "../../domain/piece";
import type { DiffItem, Fold } from "../diff/diff-items";
import type { Row } from "../diff/diff-rows";
import type { CodeNote, PlacedNotes } from "../diff/place-notes";
import type { DiffStyle } from "../state/use-diff-style";

/** The rows in the old and the new cell of a screen line; an unchanged row is in both. */
export type ScreenLine = Record<Side, number | null>;

export type NoteRow = { row: number } & ({ cells: Record<Side, CodeNote[]> } | { overFold: CodeNote[] });

/** One screen row: a pair of cells, a single cell, a fold, or notes. `key` names its rows, so it stays the same when a fold opens elsewhere. */
export type Entry = { key: string } & ({ line: ScreenLine } | { fold: Fold } | { notes: NoteRow });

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
  const entries = items.flatMap((item): Entry[] => {
    if ("fold" in item) return [{ key: `fold ${item.fold.first} ${item.fold.last}`, fold: item.fold }];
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
    return lines.map((line) => ({ key: `${line.old} ${line.new}`, line }));
  });
  return { entries, partners };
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
