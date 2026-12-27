import { listLines, type LineRange } from "../../domain/line-range";
import type { Side } from "../../domain/piece";
import type { DiffItem, Fold } from "../diff/diff-items";
import type { Row } from "../diff/diff-rows";
import type { DiffStyle } from "../state/use-diff-style";

/** The rows in the old and the new cell of a screen line; an unchanged row is in both. */
export type ScreenLine = Record<Side, number | null>;

/** A part of the diff that is drawn or left out as a whole. `key` names its rows so its height outlives a fold opened elsewhere; `startKey` keeps the layout and first row when a fold extends the segment's end. */
export type Segment = { key: string } & ({ startKey: string; lines: readonly ScreenLine[] } | { fold: Fold });

/** One screen row: a pair of cells, a single cell, or a fold. `key` names its rows, so it stays the same when a fold opens elsewhere. */
export type Entry = { key: string } & ({ line: ScreenLine } | { fold: Fold });

interface ScreenLayout {
  segments: Segment[];
  entries: Entry[];
  partners: ReadonlyMap<number, number>;
}

const SEGMENT_LINES = 40;

export function layOutLines(rows: readonly Row[], items: readonly DiffItem[], style: DiffStyle): ScreenLayout {
  const partners = new Map<number, number>();
  const segments = items.flatMap((item): Segment[] => {
    if ("fold" in item) return [{ key: `fold ${item.fold.first}`, fold: item.fold }];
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
    return cutLines(lines, style);
  });
  return { segments, entries: [], partners };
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

/** Cuts at fixed places of the file: rows that a fold adds leave the other segments as they are. */
function cutLines(lines: readonly ScreenLine[], style: DiffStyle): Segment[] {
  const place = (line: ScreenLine) => line.old ?? line.new ?? 0;
  const segments: Segment[] = [];
  let run: ScreenLine[] = [];
  const flush = () => {
    const [first, last] = [run[0], run.at(-1)];
    if (first && last) {
      const startKey = `${style} ${place(first)}`;
      segments.push({ key: `${startKey}-${last.new ?? last.old}`, startKey, lines: run });
    }
    run = [];
  };
  for (const line of lines) {
    const last = run.at(-1);
    if (last && Math.floor(place(last) / SEGMENT_LINES) !== Math.floor(place(line) / SEGMENT_LINES)) flush();
    run.push(line);
  }
  flush();
  return segments;
}

export function findSegment(segments: readonly Segment[], row: number): { segment: number; line: number } | null {
  for (const [segment, part] of segments.entries()) {
    const line = "lines" in part ? part.lines.findIndex((cells) => cells.old === row || cells.new === row) : -1;
    if (line >= 0) return { segment, line };
  }
  return null;
}
