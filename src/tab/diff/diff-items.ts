import { listLines, type LineRange } from "../../domain/line-range";
import type { ChangedLine, Side } from "../../domain/piece";
import { getChangedLine, isRowOf, type Row } from "./diff-rows";

export interface Fold {
  first: number;
  last: number;
  changedLines: number;
  routes: number;
}

/** What a diff shows from top to bottom: a run of its rows or a fold. Rows are named by their place in the diff. */
export type DiffItem = { rows: LineRange } | { fold: Fold };

/** `start` and `end` open a step of rows at that end of a fold, `both` at the two of them. */
export type FoldPart = "start" | "end" | "both" | "all";

export const EMPTY_ROWS: ReadonlySet<number> = new Set();
export const SHOWN_CONTEXT = 3;
export const OPEN_STEP = 100;
const MIN_FOLDED = 3;

export function listChangedRows(rows: readonly Row[]): ReadonlySet<number> {
  return addContext(rows, (index) => isChanged(rows, index));
}

export function listRouteRows(rows: readonly Row[], lines: readonly ChangedLine[]): ReadonlySet<number> {
  const own = new Set(lines);
  if (own.size === 0) return listChangedRows(rows);
  return addContext(rows, (index) => {
    const line = getChangedLine(rows[index]!);
    return line !== null && own.has(line);
  });
}

/** Nothing but the given lines, with the removed lines that new ones bring along. */
export function listPieceItems(rows: readonly Row[], lines: LineRange & { side: Side }): DiffItem[] {
  const isOwn = isRowOf(lines);
  return listRuns(rows, (index) => isOwn(rows[index]!)).flatMap(({ isShown, from, to }) =>
    isShown ? [{ rows: { from, to } }] : [],
  );
}

export function listOpenedRows(rows: readonly Row[], { first, last, changedLines }: Fold, part: FoldPart): number[] {
  if (changedLines > 0) {
    const opened = addContext(rows, (index) => index >= first && index <= last && isChanged(rows, index));
    return [...opened].filter((index) => index >= first && index <= last);
  }
  if (part === "all") return listLines({ from: first, to: last });
  const start = part === "end" ? [] : listLines({ from: first, to: Math.min(last, first + OPEN_STEP - 1) });
  const end = part === "start" ? [] : listLines({ from: Math.max(first, last - OPEN_STEP + 1), to: last });
  return [...start, ...end];
}

/**
 * Folds everything but `shown`, except runs of one or two rows, because a separator takes about as much room as they do.
 * `owned` holds the changed lines of each route.
 */
export function toDiffItems(
  rows: readonly Row[],
  shown: ReadonlySet<number>,
  owned: readonly (readonly ChangedLine[])[] = [],
): DiffItem[] {
  const items: DiffItem[] = [];
  for (const { isShown, from, to } of listRuns(rows, (index) => shown.has(index))) {
    const last = items.at(-1);
    if (!isShown && to - from + 1 >= MIN_FOLDED) {
      const hidden = new Set(rows.slice(from, to + 1).flatMap((row) => getChangedLine(row) ?? []));
      const routes = owned.filter((lines) => lines.some((line) => hidden.has(line))).length;
      items.push({ fold: { first: from, last: to, changedLines: hidden.size, routes } });
    } else if (last && "rows" in last) last.rows.to = to;
    else items.push({ rows: { from, to } });
  }
  return items;
}

export function findFold(items: readonly DiffItem[], row: number): Fold | null {
  for (const item of items) {
    if ("fold" in item && row >= item.fold.first && row <= item.fold.last) return item.fold;
  }
  return null;
}

function listRuns(rows: readonly Row[], isShownAt: (index: number) => boolean): (LineRange & { isShown: boolean })[] {
  const runs: (LineRange & { isShown: boolean })[] = [];
  for (const index of rows.keys()) {
    const isShown = isShownAt(index);
    const last = runs.at(-1);
    if (last?.isShown === isShown) last.to = index;
    else runs.push({ isShown, from: index, to: index });
  }
  return runs;
}

function isChanged(rows: readonly Row[], index: number): boolean {
  return rows[index]?.sign !== " ";
}

function addContext(rows: readonly Row[], isPicked: (index: number) => boolean): Set<number> {
  const shown = new Set<number>();
  for (const index of rows.keys()) {
    if (!isPicked(index)) continue;
    const from = Math.max(0, index - SHOWN_CONTEXT);
    const to = Math.min(rows.length - 1, index + SHOWN_CONTEXT);
    for (const near of listLines({ from, to })) {
      if (near === index || !isChanged(rows, near)) shown.add(near);
    }
  }
  return shown;
}
