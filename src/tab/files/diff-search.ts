import type { Side } from "../../domain/piece";
import { listChangedRows, toDiffItems } from "../diff/diff-items";
import { getSide, readRow } from "../diff/diff-rows";
import type { FileDiff } from "../diff/file-diff";

export interface DiffMatch {
  path: string;
  row: number;
  side: Side;
  start: number;
  end: number;
}

interface SearchRow {
  row: number;
  side: Side;
  lower: string;
}

interface SearchIndex {
  changed: ReadonlySet<number>;
  baseRows: readonly SearchRow[];
}

const searchIndexes = new WeakMap<FileDiff, SearchIndex>();

function getSearchIndex(diff: FileDiff): SearchIndex {
  const cached = searchIndexes.get(diff);
  if (cached !== undefined) return cached;
  const changed = listChangedRows(diff.rows);
  const index: SearchIndex = { changed, baseRows: collectSearchRows(diff, changed) };
  searchIndexes.set(diff, index);
  return index;
}

function collectSearchRows(diff: FileDiff, shown: ReadonlySet<number>): SearchRow[] {
  const items = toDiffItems(diff.rows, shown);
  const rows: SearchRow[] = [];
  for (const item of items) {
    if ("fold" in item) continue;
    for (let index = item.rows.from; index <= item.rows.to; index++) {
      const row = diff.rows[index]!;
      const side = getSide(row);
      rows.push({ row: index, side, lower: readRow(diff.text, row, side).toLowerCase() });
    }
  }
  return rows;
}

export function findMatchesInFile(diff: FileDiff, query: string, openedRows?: ReadonlySet<number>): DiffMatch[] {
  if (query.length === 0) return [];
  const needle = query.toLowerCase();
  const index = getSearchIndex(diff);
  const rows =
    openedRows && openedRows.size > 0 ? collectSearchRows(diff, index.changed.union(openedRows)) : index.baseRows;
  const matches: DiffMatch[] = [];
  for (const { row, side, lower } of rows) {
    let from = 0;
    while (true) {
      const start = lower.indexOf(needle, from);
      if (start === -1) break;
      const end = start + needle.length;
      matches.push({ path: diff.file.path, row, side, start, end });
      from = end;
    }
  }
  return matches;
}

export function isSameMatch(a: DiffMatch, b: DiffMatch): boolean {
  return a.path === b.path && a.row === b.row && a.side === b.side && a.start === b.start && a.end === b.end;
}

export function isSameMatchLine(a: DiffMatch, b: DiffMatch): boolean {
  return a.path === b.path && a.row === b.row && a.side === b.side;
}

export function stepMatchIndex(total: number, current: number, direction: 1 | -1): number {
  if (total <= 0) return -1;
  if (current < 0 || current >= total) return direction > 0 ? 0 : total - 1;
  return (current + direction + total) % total;
}

export function pickInitialMatch(
  matches: readonly DiffMatch[],
  orderedPaths: readonly string[],
  activePath: string | null,
): number {
  if (matches.length === 0) return -1;
  if (activePath === null) return 0;
  const activeOrder = orderedPaths.indexOf(activePath);
  if (activeOrder === -1) return 0;
  const order = new Map(orderedPaths.map((path, index) => [path, index]));
  const found = matches.findIndex(({ path }) => {
    const index = order.get(path);
    return index !== undefined && index >= activeOrder;
  });
  return found === -1 ? 0 : found;
}

type ShortcutEvent = Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "code" | "key">;

export function isFindShortcut(event: ShortcutEvent): boolean {
  return (
    (event.ctrlKey || event.metaKey) &&
    !event.altKey &&
    !event.shiftKey &&
    (event.code === "KeyF" || event.key.toLowerCase() === "f")
  );
}

export function isFindNextShortcut(event: ShortcutEvent): boolean {
  const isF3 = event.key === "F3" && !event.ctrlKey && !event.metaKey && !event.altKey;
  const isModG =
    (event.ctrlKey || event.metaKey) && !event.altKey && (event.code === "KeyG" || event.key.toLowerCase() === "g");
  return isF3 || isModG;
}
