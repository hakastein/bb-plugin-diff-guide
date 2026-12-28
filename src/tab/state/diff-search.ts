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

export function findMatchesInFile(diff: FileDiff, query: string, openedRows?: ReadonlySet<number>): DiffMatch[] {
  if (query.length === 0) return [];
  const needle = query.toLowerCase();
  const changed = listChangedRows(diff.rows);
  const shown = openedRows && openedRows.size > 0 ? changed.union(openedRows) : changed;
  const items = toDiffItems(diff.rows, shown);
  const matches: DiffMatch[] = [];
  for (const item of items) {
    if ("fold" in item) continue;
    for (let index = item.rows.from; index <= item.rows.to; index++) {
      const row = diff.rows[index]!;
      const side = getSide(row);
      const text = readRow(diff.text, row, side).toLowerCase();
      let from = 0;
      while (true) {
        const start = text.indexOf(needle, from);
        if (start === -1) break;
        const end = start + needle.length;
        matches.push({ path: diff.file.path, row: index, side, start, end });
        from = end;
      }
    }
  }
  return matches;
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
